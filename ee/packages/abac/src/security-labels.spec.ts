import type { IAbacAttributeDefinition, ISecurityLabel } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { accessRequirement, attributesFromPolicy, meetsRequirement, parseSpif } from '@rocket.chat/security-labels';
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
});
