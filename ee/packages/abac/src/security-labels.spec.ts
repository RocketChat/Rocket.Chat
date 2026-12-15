import { Message } from '@rocket.chat/core-services';
import type { IAbacAttributeDefinition, IRoom, ISecurityLabel } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { accessRequirement, attributesFromPolicy, encodeSecurityLabel, meetsRequirement, parseSpif } from '@rocket.chat/security-labels';
import { labelFromJson, northShieldMatrix, northShieldSpif } from '@rocket.chat/security-labels/testing';
import type { JsonLabel } from '@rocket.chat/security-labels/testing';

import { AbacService } from './index';
import { LocalPDP } from './pdp/LocalPDP';

jest.mock('@rocket.chat/core-services', () => ({
	ServiceClass: class {
		onSettingChanged = jest.fn();

		onEvent = jest.fn();
	},
	Settings: { get: jest.fn() },
	Message: { saveSystemMessage: jest.fn() },
	api: { broadcast: jest.fn() },
	ClientSafeError: class extends Error {},
	isClientSafeError: () => false,
}));

const policy = parseSpif(northShieldSpif);
const attributes = attributesFromPolicy(policy);

const attributesFromJson = (json: JsonLabel | null): IAbacAttributeDefinition[] => {
	if (!json) return [];
	return [
		...(json.cls ? [{ key: 'classification', values: [json.cls] }] : []),
		...(json.catl ?? []).map(({ name, vals }) => ({
			key: attributes.find((attribute) => attribute.name === name)?.key ?? name,
			values: vals,
		})),
	];
};

const people = northShieldMatrix.people.map(({ id, clearance }) => ({
	_id: id,
	username: id,
	abacAttributes: attributesFromJson(clearance),
}));
const everyone = people.map(({ _id }) => _id);
const label = (json: JsonLabel) => labelFromJson(policy, json);
const expectedFor = (decision: (typeof northShieldMatrix.decisions)[number], verdict: 'permit' | 'deny') =>
	everyone.filter((id) => decision.expected[id].decision === verdict).sort();
const sorted = ({ permit, deny, noAnswer }: { permit: string[]; deny: string[]; noAnswer: string[] }) => ({
	permit: [...permit].sort(),
	deny: [...deny].sort(),
	noAnswer: [...noAnswer].sort(),
});

const secret = label({ pol: 'NORTH SHIELD', cls: 'SECRET' });
const room = { abacAttributes: attributesFromJson(northShieldMatrix.ceiling.ceiling) };

describe('LocalPDP security labels', () => {
	const pdp = new LocalPDP(false, new Map(), policy);

	it.each(northShieldMatrix.decisions.map((decision) => [decision.id, decision] as const))(
		'decides %s as the matrix does',
		(_, decision) => {
			expect(sorted(pdp.decideLabelAccess(people, label(decision.label)))).toEqual({
				permit: expectedFor(decision, 'permit'),
				deny: expectedFor(decision, 'deny'),
				noAnswer: [],
			});
		},
	);

	it.each([
		['an unknown classification', { ...secret, classification: 99 }],
		['an unknown category', { ...secret, categories: [{ tagSetId: '2.999', tagType: 'restrictive' as const, lacv: '1' }] }],
		['another policy', { ...secret, policyId: '2.999.1' }],
	])('denies everyone a label with %s, and refuses it at send', (_, invalid) => {
		expect(pdp.decideLabelAccess(people, invalid)).toEqual({ permit: [], deny: everyone, noAnswer: [] });
		expect(pdp.validateSecurityLabel(invalid)).toMatchObject({ allowed: false, reason: 'invalid-label' });
	});

	it('gives readers the same answer through the database form of a label', () => {
		for (const decision of northShieldMatrix.decisions) {
			const requirement = accessRequirement(policy, label(decision.label));
			for (const person of people) {
				const access = pdp.readerAccessOf(person) ?? [];
				expect([decision.id, person._id, meetsRequirement(requirement, access)]).toEqual([
					decision.id,
					person._id,
					decision.expected[person._id].decision === 'permit',
				]);
			}
		}
	});

	it.each(northShieldMatrix.ceiling.cases.map((roomCase) => [roomCase.id, roomCase] as const))(
		'checks room case %s against the room clearance',
		(_, roomCase) => {
			expect(pdp.labelAllowedInRoom(label(roomCase.label), room).allowed).toBe(roomCase.expected === 'accept');
		},
	);

	it('lets a room without a classification attribute hold any valid label', () => {
		const topSecret = label({ pol: 'NORTH SHIELD', cls: 'TOP SECRET' });
		expect(pdp.labelAllowedInRoom(topSecret, { abacAttributes: [{ key: 'dept', values: ['eng'] }] })).toEqual({ allowed: true });
		expect(pdp.labelAllowedInRoom(topSecret, {})).toEqual({ allowed: true });
	});

	it('checks a peer server against its own clearance', () => {
		const ana = people.find(({ _id }) => _id === 'ana')?.abacAttributes;
		expect(pdp.labelAllowedForPeer(secret, ana)).toEqual({ allowed: true });
		expect(pdp.labelAllowedForPeer(secret, [])).toEqual({ allowed: false, reason: 'peer-not-cleared' });
	});

	it('reads clearances from attributes', () => {
		expect(pdp.clearanceOf([{ key: 'classification', values: ['RESTRICTED'] }])).toEqual({
			policyId: policy.id,
			classifications: [1, 2],
			categories: [],
		});
	});
});

describe('LocalPDP without an answer', () => {
	it('answers no one, and refuses every label, when no policy is loaded', () => {
		const pdp = new LocalPDP();
		expect(pdp.decideLabelAccess(people, secret)).toEqual({ permit: [], deny: [], noAnswer: everyone });
		expect(pdp.validateSecurityLabel(secret)).toEqual({ allowed: false, reason: 'no-answer' });
		expect(pdp.labelAllowedInRoom(secret, room)).toEqual({ allowed: false, reason: 'no-answer' });
		expect(pdp.labelAllowedForPeer(secret, [])).toEqual({ allowed: false, reason: 'no-answer' });
		expect(pdp.readerAccessOf(people[0])).toBeUndefined();
	});

	it('answers no one when the engine fails', () => {
		const pdp = new LocalPDP(false, new Map(), policy);
		const broken = {
			...secret,
			get categories(): ISecurityLabel['categories'] {
				throw new Error('broken label');
			},
		};
		expect(pdp.decideLabelAccess(people, broken)).toEqual({ permit: [], deny: [], noAnswer: everyone });
	});

	it('stops answering once the policy is removed', () => {
		const pdp = new LocalPDP(false, new Map(), policy);
		pdp.setSecurityPolicy(undefined);
		expect(pdp.decideLabelAccess(people, secret).noAnswer).toEqual(everyone);
	});
});

describe('AbacService security labels', () => {
	let service: AbacService;

	beforeAll(() => {
		mockModel('Users', {
			findByIds: (ids: string[]) => ({ toArray: async () => people.filter(({ _id }) => ids.includes(_id)) }),
			findOneById: async (id: string) => people.find(({ _id }) => _id === id) ?? null,
		});
	});

	beforeEach(() => {
		service = new AbacService();
		service.setPdpStrategy('local');
		service.setSecurityPolicy(policy);
	});

	it.each(northShieldMatrix.decisions.map((decision) => [decision.id, decision] as const))(
		'decides %s for every person as the matrix does',
		async (_, decision) => {
			expect(sorted(await service.decideLabelAccess(everyone, label(decision.label)))).toEqual({
				permit: expectedFor(decision, 'permit'),
				deny: expectedFor(decision, 'deny'),
				noAnswer: [],
			});
		},
	);

	it('denies a person who does not exist', async () => {
		expect(await service.decideLabelAccess(['ghost'], secret)).toEqual({ permit: [], deny: ['ghost'], noAnswer: [] });
	});

	it('keeps the policy when the PDP is replaced', async () => {
		service.setPdpStrategy('local');
		expect((await service.decideLabelAccess(['lucas'], secret)).permit).toEqual(['lucas']);
	});

	it('answers no one while the Virtru PDP is selected', async () => {
		service.setPdpStrategy('virtru');
		expect(await service.decideLabelAccess(everyone, secret)).toEqual({ permit: [], deny: [], noAnswer: everyone });
		expect(await service.getReaderAccess('ana')).toBeUndefined();
		await expect(service.assertLabelAllowed({ label: secret, senderId: 'ana', room: { _id: 'r1' } })).rejects.toThrow(
			'error-security-labels-unavailable',
		);
	});

	it('returns a reader access that agrees with the decision', async () => {
		const requirement = accessRequirement(policy, secret);
		expect(meetsRequirement(requirement, (await service.getReaderAccess('lucas')) ?? [])).toBe(true);
		expect(meetsRequirement(requirement, (await service.getReaderAccess('sofia')) ?? [])).toBe(false);
	});

	describe('assertLabelAllowed', () => {
		const roomWithClearance = { _id: 'r1', ...room };

		it('accepts a valid label the sender is cleared for, within the room clearance', async () => {
			await expect(service.assertLabelAllowed({ label: secret, senderId: 'lucas', room: roomWithClearance })).resolves.toBeUndefined();
		});

		it.each([
			['an invalid label', { ...secret, classification: 99 }, 'lucas', 'error-security-label-invalid'],
			['a sender without the clearance', secret, 'sofia', 'error-security-label-not-cleared'],
			['a sender without any clearance', secret, 'noah', 'error-security-label-not-cleared'],
			[
				'a label above the room clearance',
				label({ pol: 'NORTH SHIELD', cls: 'TOP SECRET' }),
				'ana',
				'error-security-label-not-allowed-in-room',
			],
		])('refuses %s', async (_, refused, senderId, code) => {
			await expect(service.assertLabelAllowed({ label: refused, senderId, room: roomWithClearance })).rejects.toThrow(code);
		});

		it('refuses every label without a policy', async () => {
			service.setSecurityPolicy(undefined);
			await expect(service.assertLabelAllowed({ label: secret, senderId: 'ana', room: roomWithClearance })).rejects.toThrow(
				'error-security-labels-unavailable',
			);
		});
	});

	describe('setRoomSecurityLabels', () => {
		const actor = { _id: 'admin', username: 'admin', name: 'Admin' };
		let stored: Partial<IRoom>;
		const setSecurityLabelsById = jest.fn(async (_id: string, securityLabels: IRoom['securityLabels']) => {
			stored = { ...stored, securityLabels };
			return stored as IRoom;
		});
		const createAuditServerEvent = jest.fn(async () => undefined);

		beforeAll(() => {
			mockModel('Rooms', {
				findOneByIdAndType: async (_id: string, t: string) => (t === 'p' && _id === stored._id ? stored : null),
				setSecurityLabelsById,
			});
			mockModel('ServerEvents', { createAuditServerEvent });
		});

		beforeEach(() => {
			stored = { _id: 'r1', t: 'p', name: 'intel-assessments', ...room };
			jest.mocked(Message.saveSystemMessage).mockClear();
			setSecurityLabelsById.mockClear();
			createAuditServerEvent.mockClear();
		});

		const restricted = label({ pol: 'NORTH SHIELD', cls: 'RESTRICTED' });
		const posted = () => jest.mocked(Message.saveSystemMessage).mock.calls.map(([type]) => type);

		it('turns labels on with a default within the room clearance, and says so in the room', async () => {
			await service.setRoomSecurityLabels('r1', { enabled: true, defaultLabel: restricted }, actor);

			expect(setSecurityLabelsById).toHaveBeenCalledWith('r1', { enabled: true, defaultLabel: restricted });
			expect(posted()).toEqual(['abac-security-labels-enabled']);
			expect(createAuditServerEvent).toHaveBeenCalledWith(
				'abac.object.security.labels.changed',
				expect.objectContaining({ change: 'enabled', previous: null }),
				expect.objectContaining({ _id: 'admin' }),
			);
		});

		it('announces a new default, and nothing when the same default comes back', async () => {
			await service.setRoomSecurityLabels('r1', { enabled: true }, actor);
			await service.setRoomSecurityLabels('r1', { enabled: true, defaultLabel: secret }, actor);
			await service.setRoomSecurityLabels('r1', { enabled: true, defaultLabel: { ...secret, categories: [...secret.categories] } }, actor);

			expect(posted()).toEqual(['abac-security-labels-enabled', 'abac-security-labels-default-changed']);
		});

		it('drops the default when labels are turned off', async () => {
			await service.setRoomSecurityLabels('r1', { enabled: true, defaultLabel: secret }, actor);
			await service.setRoomSecurityLabels('r1', { enabled: false, defaultLabel: secret }, actor);

			expect(stored.securityLabels).toEqual({ enabled: false });
			expect(posted()).toEqual(['abac-security-labels-enabled', 'abac-security-labels-disabled']);
		});

		it.each([
			['an invalid default', { ...secret, classification: 99 }, 'error-security-label-invalid'],
			['a default above the room clearance', label({ pol: 'NORTH SHIELD', cls: 'TOP SECRET' }), 'error-security-label-not-allowed-in-room'],
		])('refuses %s and changes nothing', async (_, defaultLabel, code) => {
			await expect(service.setRoomSecurityLabels('r1', { enabled: true, defaultLabel }, actor)).rejects.toThrow(code);
			expect(setSecurityLabelsById).not.toHaveBeenCalled();
			expect(posted()).toEqual([]);
		});

		it('refuses to turn labels on without a policy, but still turns them off', async () => {
			await service.setRoomSecurityLabels('r1', { enabled: true }, actor);
			service.setSecurityPolicy(undefined);

			await expect(service.setRoomSecurityLabels('r1', { enabled: true }, actor)).rejects.toThrow('error-security-labels-unavailable');
			await service.setRoomSecurityLabels('r1', { enabled: false }, actor);
			expect(stored.securityLabels).toEqual({ enabled: false });
		});
	});

	describe('labelMessage', () => {
		const sender = (id: string) => ({ _id: id, username: id });
		let stored: Partial<IRoom>;

		const changeSetting = async (key: string, value: unknown) => {
			const handler = jest.mocked(service.onSettingChanged).mock.calls.find(([name]) => name === key)?.[1];
			await handler?.({ setting: { _id: key, value } } as never);
		};

		const turnOn = async ({ required = true, workspaceDefault = 'none' } = {}) => {
			await changeSetting('ABAC_Enabled', true);
			await changeSetting('ABAC_Security_Labels_Enabled', true);
			await changeSetting('ABAC_Security_Labels_Required', required);
			await changeSetting('ABAC_Security_Labels_Default_Room_Label', workspaceDefault);
		};

		beforeAll(() => {
			mockModel('Rooms', { findOneById: async (_id: string) => (_id === stored._id ? stored : null) });
		});

		beforeEach(() => {
			stored = { _id: 'r1', t: 'p', ...room, securityLabels: { enabled: true } };
		});

		it('says labels are on only with ABAC, labels and a policy all on', async () => {
			expect(await service.areSecurityLabelsOn()).toBe(false);
			await turnOn();
			expect(await service.areSecurityLabelsOn()).toBe(true);
			service.setSecurityPolicy(undefined);
			expect(await service.areSecurityLabelsOn()).toBe(false);
		});

		it('labels a message with the label its sender chose, and what a reader must hold to read it', async () => {
			await turnOn();
			const labelled = await service.labelMessage({ label: secret, sender: sender('lucas'), rid: 'r1' });

			expect(labelled).toMatchObject({
				securityLabel: { ...secret, creationDateTime: expect.any(Date) },
				securityLabelMeta: { source: 'sender', appliedBy: { _id: 'lucas', username: 'lucas' }, appliedAt: expect.any(Date) },
				securityAccess: accessRequirement(policy, secret),
			});
			expect(labelled?.securityLabelMeta.policyVersion).toBe(policy.version);
		});

		it("falls back to the room's default label", async () => {
			await turnOn();
			const restricted = label({ pol: 'NORTH SHIELD', cls: 'RESTRICTED' });
			stored.securityLabels = { enabled: true, defaultLabel: restricted };

			await expect(service.labelMessage({ sender: sender('lucas'), rid: 'r1' })).resolves.toMatchObject({
				securityLabel: { classification: restricted.classification },
				securityLabelMeta: { source: 'room-default' },
			});
		});

		it.each([
			['lowest', 'UNCLASSIFIED'],
			['highest', 'CONFIDENTIAL'],
		])('falls back to the %s classification the sender may use in the room', async (workspaceDefault, expected) => {
			await turnOn({ workspaceDefault });

			const labelled = await service.labelMessage({ sender: sender('sofia'), rid: 'r1' });
			expect(labelled?.securityLabel.classification).toBe(label({ pol: 'NORTH SHIELD', cls: expected }).classification);
			expect(labelled?.securityLabelMeta.source).toBe('workspace-default');
		});

		it('refuses a message without a label when labels are required, and lets it through when they are not', async () => {
			await turnOn();
			await expect(service.labelMessage({ sender: sender('lucas'), rid: 'r1' })).rejects.toThrow('error-security-label-required');

			await changeSetting('ABAC_Security_Labels_Required', false);
			await expect(service.labelMessage({ sender: sender('lucas'), rid: 'r1' })).resolves.toBeUndefined();
		});

		it.each([
			['a room with labels off', async () => turnOn(), { securityLabels: { enabled: false } }],
			['a room that never had labels', async () => turnOn(), { securityLabels: undefined }],
			['a workspace with labels off', async () => changeSetting('ABAC_Security_Labels_Enabled', false), {}],
			['a workspace with ABAC off', async () => changeSetting('ABAC_Enabled', false), {}],
		])('refuses a label in %s, and leaves other messages unlabelled', async (_, setUp, roomChange) => {
			await setUp();
			stored = { ...stored, ...roomChange };

			await expect(service.labelMessage({ label: secret, sender: sender('lucas'), rid: 'r1' })).rejects.toThrow(
				'error-security-labels-not-enabled-in-room',
			);
			await expect(service.labelMessage({ sender: sender('lucas'), rid: 'r1' })).resolves.toBeUndefined();
		});

		it.each([
			['a label that is not an object', 'SECRET'],
			['a label without a policy', { classification: 3, categories: [] }],
			['a category of an unknown kind', { ...secret, categories: [{ tagSetId: '1', tagType: 'other', lacv: '1' }] }],
		])('refuses %s', async (_, sent) => {
			await turnOn();
			await expect(service.labelMessage({ label: sent, sender: sender('lucas'), rid: 'r1' })).rejects.toThrow(
				'error-security-label-invalid',
			);
		});

		it('checks the chosen label as any other: the sender and the room must be cleared for it', async () => {
			await turnOn();
			await expect(service.labelMessage({ label: secret, sender: sender('sofia'), rid: 'r1' })).rejects.toThrow(
				'error-security-label-not-cleared',
			);
			await expect(
				service.labelMessage({ label: label({ pol: 'NORTH SHIELD', cls: 'TOP SECRET' }), sender: sender('ana'), rid: 'r1' }),
			).rejects.toThrow('error-security-label-not-allowed-in-room');
		});

		it('refuses the room default to a sender not cleared for it', async () => {
			await turnOn();
			stored.securityLabels = { enabled: true, defaultLabel: secret };
			await expect(service.labelMessage({ sender: sender('sofia'), rid: 'r1' })).rejects.toThrow('error-security-label-not-cleared');
		});

		it('ignores dates a client sent with its label', async () => {
			await turnOn();
			const labelled = await service.labelMessage({
				label: { ...secret, creationDateTime: '2000-01-01T00:00:00Z' },
				sender: sender('lucas'),
				rid: 'r1',
			});
			expect(labelled?.securityLabel.creationDateTime?.getFullYear()).not.toBe(2000);
		});

		describe('from a remote XMPP server', () => {
			const remote = {
				_id: 'remote-bob',
				username: 'bob@peer.example',
				xmppFederation: { version: 1, jid: 'bob@peer.example', origin: 'peer.example' },
			};
			const lucasAttributes = people.find(({ _id }) => _id === 'lucas')?.abacAttributes;
			const clearances: Record<string, IAbacAttributeDefinition[]> = {};
			const audited = jest.fn();
			const xml = (labelled: ISecurityLabel) => encodeSecurityLabel(policy, labelled);
			const decide = (labels: string[], peerAttributes = clearances['peer.example']) =>
				service.authorizeXmppMessage({ labels, peerDomain: 'peer.example', peerAttributes, rid: 'r1' });

			beforeAll(() => {
				mockModel('Users', {
					findByIds: (ids: string[]) => ({ toArray: async () => people.filter(({ _id }) => ids.includes(_id)) }),
					findOneById: async (id: string) => (id === remote._id ? remote : (people.find(({ _id }) => _id === id) ?? null)),
				});
				mockModel('XmppPeerClearances', {
					findOneByDomain: async (domain: string) => (clearances[domain] ? { _id: domain, abacAttributes: clearances[domain] } : null),
				});
				mockModel('ServerEvents', { createAuditServerEvent: async (...args: unknown[]) => audited(...args) });
			});

			beforeEach(() => {
				clearances['peer.example'] = lucasAttributes ?? [];
				audited.mockReset();
			});

			it('accepts a label the peer and the room are cleared for, and stores it as the peer sent it (security-labels R3, R7)', async () => {
				await turnOn();
				expect(await decide([xml(secret)])).toEqual({ accept: true, label: secret });

				await expect(service.labelMessage({ label: secret, sender: remote, rid: 'r1' })).resolves.toMatchObject({
					securityLabel: { classification: secret.classification },
					securityLabelMeta: { source: 'peer', appliedBy: { _id: remote._id } },
					securityAccess: accessRequirement(policy, secret),
				});
			});

			it('refuses a label the peer is not cleared for, before the room is asked, and audits it (security-labels R7, R9)', async () => {
				await turnOn();
				clearances['peer.example'] = [];
				expect(await decide([xml(secret)])).toEqual({ accept: false, condition: 'policy-violation', reason: 'peer-not-cleared' });
				expect(audited).toHaveBeenCalledWith(
					'abac.xmpp.message.refused',
					expect.objectContaining({ domain: 'peer.example', refusal: 'peer-not-cleared' }),
					{ type: 'system' },
				);
				await expect(service.labelMessage({ label: secret, sender: remote, rid: 'r1' })).rejects.toThrow(
					'error-security-label-peer-not-cleared',
				);
			});

			it('refuses a label the room is not cleared for (security-labels R7)', async () => {
				await turnOn();
				clearances['peer.example'] = people.find(({ _id }) => _id === 'ana')?.abacAttributes ?? [];
				const topSecret = label({ pol: 'NORTH SHIELD', cls: 'TOP SECRET' });
				expect(await decide([xml(topSecret)])).toMatchObject({ accept: false, reason: 'room-not-cleared' });
			});

			it('refuses with not-acceptable what is not one label of the active policy (security-labels R2)', async () => {
				await turnOn();
				expect(await decide(['<securitylabel xmlns="urn:xmpp:sec-label:0"/>'])).toEqual({
					accept: false,
					condition: 'not-acceptable',
					reason: 'invalid-label',
				});
				expect(await decide([xml(secret), xml(secret)])).toMatchObject({ condition: 'not-acceptable' });
			});

			it('refuses an unlabelled message while labels are required, and gives it the room default otherwise (security-labels R8)', async () => {
				await turnOn();
				expect(await decide([])).toMatchObject({ accept: false, reason: 'no-label' });

				await turnOn({ required: false });
				const restricted = label({ pol: 'NORTH SHIELD', cls: 'RESTRICTED' });
				stored.securityLabels = { enabled: true, defaultLabel: restricted };
				expect(await decide([])).toEqual({ accept: true, label: restricted });
				await expect(service.labelMessage({ sender: remote, rid: 'r1' })).resolves.toMatchObject({
					securityLabelMeta: { source: 'room-default' },
				});
			});

			it('refuses a label in a room that does not take labels, and ignores labels while they are off (security-labels R4)', async () => {
				await turnOn();
				stored.securityLabels = { enabled: false };
				expect(await decide([xml(secret)])).toMatchObject({ accept: false, reason: 'room-not-cleared' });

				await changeSetting('ABAC_Security_Labels_Enabled', false);
				expect(await decide([xml(secret)])).toEqual({ accept: true });
			});

			it('takes labels in a direct message with a remote user without the room enabling them (security-labels Q4)', async () => {
				await turnOn();
				stored = {
					_id: 'r1',
					t: 'd',
					securityLabels: undefined,
					xmppFederation: { version: 1, role: 'dm', origin: 'peer.example', with: 'bob@peer.example' },
				};
				expect(await decide([xml(secret)])).toEqual({ accept: true, label: secret });
			});

			it('takes labels in every room federated over XMPP without the room enabling them (security-labels R24)', async () => {
				await turnOn();
				for (const xmppFederation of [
					{ version: 1, role: 'remote-muc', origin: 'peer.example', muc: 'ops@peer.example' },
					{ version: 1, role: 'host-muc', origin: 'rc.example', muc: 'lobby@conference.rc.example' },
				] as const) {
					stored = { _id: 'r1', t: 'c', securityLabels: undefined, xmppFederation };
					expect(await decide([xml(secret)])).toEqual({ accept: true, label: secret });
				}
			});

			it('names, among the peers, only those cleared for a label (security-labels R10, R20)', async () => {
				await turnOn();
				const peers = [
					{ domain: 'peer.example', abacAttributes: lucasAttributes },
					{ domain: 'low.example', abacAttributes: [] },
					{ domain: 'unknown.example' },
				];
				expect(await service.permittedXmppPeers({ label: xml(secret), peers })).toEqual(['peer.example']);
				expect(await service.permittedXmppPeers({ label: '<not-a-label/>', peers })).toEqual([]);
			});

			describe('corrections and the room subject', () => {
				const originals: Record<string, { rid: string; securityLabel?: ISecurityLabel }> = {};

				beforeAll(() => {
					mockModel('Messages', { findOneById: async (id: string) => originals[id] ?? null });
				});

				it('accepts a label carried in two forms only when both are the same label (security-labels R23)', async () => {
					await turnOn();
					const restricted = label({ pol: 'NORTH SHIELD', cls: 'RESTRICTED' });
					const binding = (sent: ISecurityLabel): string => {
						const confidentialityLabel = /<ConfidentialityLabel[\s\S]*<\/ConfidentialityLabel>/.exec(xml(sent))?.[0] ?? '';
						return `<BindingData xmlns="urn:nato:stanag:4778:profile:xmpp:1:0"><BindingDataObject><BindingInformation xmlns="urn:nato:stanag:4778:bindinginformation:1:0"><MetadataBindingContainer><MetadataBinding><Metadata>${confidentialityLabel.replace(/ConfidentialityLabel/g, 'originatorConfidentialityLabel')}</Metadata><DataReference URI=""/></MetadataBinding></MetadataBindingContainer></BindingInformation></BindingDataObject></BindingData>`;
					};
					const authorize = (labels: string[]) =>
						service.authorizeXmppMessage({ labels, peerDomain: 'peer.example', peerAttributes: clearances['peer.example'], rid: 'r1' });

					expect(await authorize([xml(secret), binding(secret)])).toEqual({ accept: true, label: secret });
					expect(await authorize([binding(secret)])).toEqual({ accept: true, label: secret });
					expect(await authorize([xml(secret), binding(restricted)])).toEqual({
						accept: false,
						condition: 'not-acceptable',
						reason: 'invalid-label',
					});
				});

				it('refuses with not-acceptable a correction whose label differs from the message it replaces (security-labels R18)', async () => {
					await turnOn();
					const restricted = label({ pol: 'NORTH SHIELD', cls: 'RESTRICTED' });
					originals.m1 = { rid: 'r1', securityLabel: secret };
					originals.elsewhere = { rid: 'r2', securityLabel: secret };

					expect(
						await service.authorizeXmppMessage({
							labels: [xml(secret)],
							peerDomain: 'peer.example',
							peerAttributes: clearances['peer.example'],
							rid: 'r1',
							replaces: 'm1',
						}),
					).toEqual({ accept: true, label: secret });
					expect(
						await service.authorizeXmppMessage({
							labels: [xml(restricted)],
							peerDomain: 'peer.example',
							peerAttributes: clearances['peer.example'],
							rid: 'r1',
							replaces: 'm1',
						}),
					).toEqual({ accept: false, condition: 'not-acceptable', reason: 'label-changed' });
					expect(audited).toHaveBeenCalledWith('abac.xmpp.message.refused', expect.objectContaining({ refusal: 'label-changed' }), {
						type: 'system',
					});
					expect(
						await service.authorizeXmppMessage({
							labels: [xml(restricted)],
							peerDomain: 'peer.example',
							peerAttributes: clearances['peer.example'],
							rid: 'r1',
							replaces: 'elsewhere',
						}),
					).toMatchObject({ accept: true });
				});

				it('offers a remote server, as a catalog, the classifications it and the room are cleared for (security-labels R19)', async () => {
					await turnOn();
					clearances['peer.example'] = people.find(({ _id }) => _id === 'sofia')?.abacAttributes ?? [];
					stored.securityLabels = { enabled: true, defaultLabel: label({ pol: 'NORTH SHIELD', cls: 'RESTRICTED' }) };

					const catalog = await service.xmppLabelCatalog({ rid: 'r1', peerAttributes: clearances['peer.example'] });
					expect(catalog?.map(({ selector, default: isDefault }) => [selector, isDefault])).toEqual([
						[expect.stringContaining('UNCLASSIFIED'), false],
						[expect.stringContaining('RESTRICTED'), true],
						[expect.stringContaining('CONFIDENTIAL'), false],
					]);
					expect(catalog?.[0].label).toContain('urn:xmpp:sec-label:0');

					expect(await service.xmppLabelCatalog({ rid: 'r1', peerAttributes: [] })).toEqual([]);
					stored.securityLabels = { enabled: false };
					expect(await service.xmppLabelCatalog({ rid: 'r1', peerAttributes: clearances['peer.example'] })).toBeUndefined();
				});

				it('labels the subject of a room with the highest classification it accepts (security-labels R15)', async () => {
					await turnOn();
					expect(await service.xmppSubjectLabel('r1')).toBe(xml(secret));
					expect(await service.xmppSubjectLabel('r1')).toMatch(/<displaymarking[^>]*>[^<]*SECRET[^<]*<\/displaymarking>/);

					stored.securityLabels = { enabled: false };
					expect(await service.xmppSubjectLabel('r1')).toBeUndefined();

					stored.securityLabels = { enabled: true };
					await changeSetting('ABAC_Security_Labels_Enabled', false);
					expect(await service.xmppSubjectLabel('r1')).toBeUndefined();
				});
				it('marks the header of a room limited to a classification with the highest it accepts (security-labels R21)', async () => {
					await turnOn();
					expect(await service.roomHeaderLabel('r1')).toEqual({
						policyId: secret.policyId,
						classification: secret.classification,
						categories: [],
					});

					stored = { ...stored, abacAttributes: stored.abacAttributes?.filter(({ key }) => key !== 'classification') };
					expect(await service.roomHeaderLabel('r1')).toBeUndefined();
				});

				it('marks no room header while labels are off (security-labels R21)', async () => {
					await turnOn();
					await changeSetting('ABAC_Security_Labels_Enabled', false);
					expect(await service.roomHeaderLabel('r1')).toBeUndefined();
				});
			});

			describe('sent by a local member', () => {
				const dm = {
					_id: 'r1',
					t: 'd' as const,
					xmppFederation: { version: 1 as const, role: 'dm' as const, origin: 'peer.example', with: 'bob@peer.example' },
				};

				it('labels a direct message to a server cleared for the label, without the room enabling labels (security-labels R1)', async () => {
					await turnOn();
					stored = dm;
					await expect(service.labelMessage({ label: secret, sender: sender('lucas'), rid: 'r1' })).resolves.toMatchObject({
						securityLabel: { classification: secret.classification },
					});
				});

				it('refuses, before it is stored, a label the receiving server is not cleared for (security-labels R11, R16)', async () => {
					await turnOn();
					clearances['peer.example'] = [];
					stored = dm;
					await expect(service.labelMessage({ label: secret, sender: sender('lucas'), rid: 'r1' })).rejects.toThrow(
						'error-security-label-not-cleared',
					);

					stored = {
						_id: 'r1',
						t: 'p',
						...room,
						securityLabels: { enabled: true },
						xmppFederation: { version: 1, role: 'remote-muc', origin: 'peer.example', muc: 'ops@peer.example' },
					};
					await expect(service.labelMessage({ label: secret, sender: sender('lucas'), rid: 'r1' })).rejects.toThrow(
						'error-security-label-not-cleared',
					);
				});

				it('leaves each server to a room hosted here (security-labels R13)', async () => {
					await turnOn();
					clearances['peer.example'] = [];
					stored = {
						_id: 'r1',
						t: 'p',
						...room,
						securityLabels: { enabled: true },
						xmppFederation: { version: 1, role: 'host-muc', origin: 'rc.example', muc: 'team@conference.rc.example' },
					};
					await expect(service.labelMessage({ label: secret, sender: sender('lucas'), rid: 'r1' })).resolves.toBeDefined();
				});

				it('offers in a direct message only what the receiving server is also cleared for (security-labels R11)', async () => {
					await turnOn();
					stored = dm;
					clearances['peer.example'] = people.find(({ _id }) => _id === 'sofia')?.abacAttributes ?? [];
					const options = await service.getSecurityLabelOptions('r1', { senderId: 'lucas' });
					expect(options.classifications.map(({ name }) => name)).toEqual(['UNCLASSIFIED', 'RESTRICTED', 'CONFIDENTIAL']);

					clearances['peer.example'] = [];
					expect((await service.getSecurityLabelOptions('r1', { senderId: 'lucas' })).classifications).toEqual([]);
				});

				it('offers labels in a public channel hosted over XMPP, and in no other public channel (security-labels R24)', async () => {
					await turnOn();
					stored = {
						_id: 'r1',
						t: 'c',
						name: 'lobby',
						xmppFederation: { version: 1, role: 'host-muc', origin: 'rc.example', muc: 'lobby@conference.rc.example' },
					};
					expect((await service.getSecurityLabelOptions('r1', { senderId: 'lucas' })).classifications.length).toBeGreaterThan(0);

					stored = { _id: 'r1', t: 'c', name: 'general' };
					await expect(service.getSecurityLabelOptions('r1', { senderId: 'lucas' })).rejects.toThrow();
				});

				it('writes a stored label in the form it is sent in, and nothing while labels are off (security-labels R1, R4)', async () => {
					await turnOn();
					expect(await service.encodeXmppLabel(secret)).toBe(xml(secret));

					await changeSetting('ABAC_Security_Labels_Enabled', false);
					expect(await service.encodeXmppLabel(secret)).toBeUndefined();
				});
			});
		});

		describe('quoting labelled messages', () => {
			const releasableTo = (...vals: string[]) => ({ type: 'P' as const, name: 'Releasable To', vals });
			const intel = { type: 'R' as const, name: 'Special Category', vals: ['INTEL'] };
			const restrictedNsoBra = label({ pol: 'NORTH SHIELD', cls: 'RESTRICTED', catl: [releasableTo('NSO', 'BRA')] });
			const confidentialIntelNso = label({ pol: 'NORTH SHIELD', cls: 'CONFIDENTIAL', catl: [intel, releasableTo('NSO')] });

			it('labels the message with the least restrictive label covering every quoted one, instead of a default', async () => {
				await turnOn();
				stored.securityLabels = { enabled: true, defaultLabel: secret };

				const labelled = await service.labelMessage({
					sender: sender('lucas'),
					rid: 'r1',
					quoted: [restrictedNsoBra, confidentialIntelNso],
				});
				expect(labelled?.securityLabelMeta.source).toBe('quote');
				expect(labelled?.securityLabel.classification).toBe(confidentialIntelNso.classification);
				expect(labelled?.securityLabel.categories).toEqual(expect.arrayContaining(confidentialIntelNso.categories));
				expect(labelled?.securityLabel.categories).toHaveLength(confidentialIntelNso.categories.length);
			});

			it('keeps a label its sender chose only when it covers the quoted ones', async () => {
				await turnOn();
				const secretNso = label({ pol: 'NORTH SHIELD', cls: 'SECRET', catl: [releasableTo('NSO')] });

				await expect(
					service.labelMessage({ label: secretNso, sender: sender('lucas'), rid: 'r1', quoted: [restrictedNsoBra] }),
				).resolves.toMatchObject({ securityLabelMeta: { source: 'sender' } });
				await expect(
					service.labelMessage({ label: secret, sender: sender('lucas'), rid: 'r1', quoted: [restrictedNsoBra] }),
				).rejects.toThrow('error-security-label-quote-not-allowed');
			});

			it('refuses quoted messages releasable to no party in common', async () => {
				await turnOn();
				const quoted = [
					label({ pol: 'NORTH SHIELD', cls: 'RESTRICTED', catl: [releasableTo('NSO')] }),
					label({ pol: 'NORTH SHIELD', cls: 'RESTRICTED', catl: [releasableTo('BRA')] }),
				];
				await expect(service.labelMessage({ sender: sender('lucas'), rid: 'r1', quoted })).rejects.toThrow(
					'error-security-label-quote-not-allowed',
				);
			});

			it('refuses quoting labelled messages in a room without labels', async () => {
				await turnOn();
				stored.securityLabels = { enabled: false };
				await expect(service.labelMessage({ sender: sender('lucas'), rid: 'r1', quoted: [restrictedNsoBra] })).rejects.toThrow(
					'error-security-label-quote-not-allowed',
				);
			});

			it('checks the covering label as any other: the sender must be cleared for it', async () => {
				await turnOn();
				await expect(service.labelMessage({ sender: sender('sofia'), rid: 'r1', quoted: [secret] })).rejects.toThrow(
					'error-security-label-not-cleared',
				);
			});
		});

		describe('editing', () => {
			afterEach(() => changeSetting('ABAC_Security_Labels_Allow_Text_Edits', true));

			it('lets an editor cleared for the label change the text', async () => {
				await turnOn();
				await expect(service.assertMessageEditAllowed({ label: secret, editorId: 'lucas' })).resolves.toBeUndefined();
				await expect(service.assertMessageEditAllowed({ editorId: 'sofia' })).resolves.toBeUndefined();
			});

			it('refuses an editor not cleared for the label', async () => {
				await turnOn();
				await expect(service.assertMessageEditAllowed({ label: secret, editorId: 'sofia' })).rejects.toThrow(
					'error-security-label-not-cleared',
				);
			});

			it('refuses text edits of labelled messages while the workspace keeps them as sent', async () => {
				await turnOn();
				await changeSetting('ABAC_Security_Labels_Allow_Text_Edits', false);
				await expect(service.assertMessageEditAllowed({ label: secret, editorId: 'lucas' })).rejects.toThrow(
					'error-security-label-edit-not-allowed',
				);
				await expect(service.assertMessageEditAllowed({ editorId: 'lucas' })).resolves.toBeUndefined();
			});

			it('refuses a quote the label does not cover, and any labelled quote in an unlabelled message', async () => {
				await turnOn();
				const restricted = label({ pol: 'NORTH SHIELD', cls: 'RESTRICTED' });
				await expect(service.assertMessageEditAllowed({ label: secret, editorId: 'lucas', quoted: [restricted] })).resolves.toBeUndefined();
				await expect(service.assertMessageEditAllowed({ label: restricted, editorId: 'lucas', quoted: [secret] })).rejects.toThrow(
					'error-security-label-quote-not-allowed',
				);
				await expect(service.assertMessageEditAllowed({ editorId: 'lucas', quoted: [secret] })).rejects.toThrow(
					'error-security-label-quote-not-allowed',
				);
			});
		});
	});

	describe('label options and descriptions', () => {
		const names = (options: Awaited<ReturnType<AbacService['getSecurityLabelOptions']>>) => ({
			classifications: options.classifications.map(({ name }) => name),
			tags: Object.fromEntries(options.tags.map(({ name, categories }) => [name, categories.map((category) => category.name)])),
		});

		beforeAll(() => {
			mockModel('Rooms', {
				findOneById: async (_id: string) => ({ _id, t: 'p', ...room }),
			});
		});

		it('offers, for a room default, what the room clearance covers', async () => {
			const options = names(await service.getSecurityLabelOptions('r1', {}));

			expect(options.classifications).toEqual(['UNCLASSIFIED', 'RESTRICTED', 'CONFIDENTIAL', 'SECRET']);
			expect(options.tags).toMatchObject({ 'Special Category': ['INTEL'], 'Releasable To': ['NSO'] });
		});

		it("offers informative categories only where the room's attributes hold them", async () => {
			expect(names(await service.getSecurityLabelOptions('r1', {})).tags).not.toHaveProperty('Administrative');

			mockModel('Rooms', {
				findOneById: async (_id: string) => ({
					_id,
					t: 'p',
					abacAttributes: [...room.abacAttributes, { key: 'administrative', values: ['STAFF'] }],
				}),
			});
			try {
				expect(names(await service.getSecurityLabelOptions('r1', {})).tags).toMatchObject({ Administrative: ['STAFF'] });
			} finally {
				mockModel('Rooms', { findOneById: async (_id: string) => ({ _id, t: 'p', ...room }) });
			}
		});

		it('offers every informative category in a room that limits no labels', async () => {
			mockModel('Rooms', { findOneById: async (_id: string) => ({ _id, t: 'p', abacAttributes: [{ key: 'dept', values: ['eng'] }] }) });
			try {
				expect(names(await service.getSecurityLabelOptions('r1', {})).tags).toMatchObject({
					Administrative: ['STAFF', 'MEDICAL', 'COMMERCIAL', 'PERSONAL'],
				});
			} finally {
				mockModel('Rooms', { findOneById: async (_id: string) => ({ _id, t: 'p', ...room }) });
			}
		});

		it('narrows the options to what the sender is also cleared for', async () => {
			expect(names(await service.getSecurityLabelOptions('r1', { senderId: 'sofia' }))).toMatchObject({
				classifications: ['UNCLASSIFIED', 'RESTRICTED', 'CONFIDENTIAL'],
				tags: { 'Releasable To': ['NSO'] },
			});
			expect((await service.getSecurityLabelOptions('r1', { senderId: 'noah' })).classifications).toEqual([]);
		});

		it('describes a label with its markings', async () => {
			const description = await service.describeSecurityLabel(secret);

			expect(description.valid).toBe(true);
			expect(description.marking.text).toContain('SECRET');
			expect(description.portionMarking.text).toEqual(expect.any(String));
			expect(description.details).toMatchObject({ classification: { name: 'SECRET' }, tags: expect.any(Array) });
			expect((await service.describeSecurityLabel({ ...secret, classification: 99 })).valid).toBe(false);
		});

		it('refuses both without a policy', async () => {
			service.setSecurityPolicy(undefined);
			await expect(service.getSecurityLabelOptions('r1', {})).rejects.toThrow('error-security-labels-unavailable');
			await expect(service.describeSecurityLabel(secret)).rejects.toThrow('error-security-labels-unavailable');
		});
	});
});
