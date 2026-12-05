import type { IAbacAttribute, IAbacSecurityPolicy, IRoom, IUser } from '@rocket.chat/core-typings';
import { accessRequirement, parseSpif } from '@rocket.chat/security-labels';
import { labelFromJson, northShieldSpif } from '@rocket.chat/security-labels/testing';
import type { Collection, Document } from 'mongodb';

import { AbacService } from './index';
import { acquireSharedInMemoryMongo, type SharedMongoConnection } from './test-helpers/mongoMemoryServer';

const mockSettingsSet = jest.fn();
const mockBroadcast = jest.fn();
const settings: Record<string, unknown> = {
	ABAC_Enabled: true,
	ABAC_PDP_Type: 'local',
	ABAC_Attribute_Store: 'local',
	ABAC_Restrict_To_Owned_Attributes: false,
	ABAC_Enforce_All_Rooms: false,
	ABAC_Required_Attributes: [],
	Abac_Cache_Decision_Time_Seconds: 300,
};

jest.mock('@rocket.chat/core-services', () => ({
	...jest.requireActual('@rocket.chat/core-services'),
	ServiceClass: class {
		onSettingChanged = jest.fn();

		onEvent = jest.fn();
	},
	api: { broadcast: (...args: unknown[]) => mockBroadcast(...args) },
	License: { hasModule: async () => true },
	Settings: {
		get: async (id: string) => settings[id],
		set: (...args: unknown[]) => mockSettingsSet(...args),
	},
}));

const actor = { _id: 'admin', username: 'admin', name: 'Admin' };

const version = (n: number, xml = northShieldSpif) => xml.replace('version="3"', `version="${n}"`);
const withoutPortugal = (xml: string) => xml.replace(/<tagCategory name="PRT" lacv="620">[\s\S]*?<\/tagCategory>/, '');

let sharedMongo: SharedMongoConnection;
let attributesCol: Collection<IAbacAttribute>;
let policiesCol: Collection<IAbacSecurityPolicy>;
let roomsCol: Collection<Pick<IRoom, '_id' | 't' | 'name' | 'abacAttributes'>>;
let usersCol: Collection<Pick<IUser, '_id' | 'username' | 'abacAttributes'>>;
let eventsCol: Collection<Document>;

const startedService = async () => {
	const service = new AbacService();
	await service.started();
	return service;
};

jest.setTimeout(20_000);

let testStartedAt: Date;

const policyEvents = async (expected: number) => {
	const deadline = Date.now() + 2000;
	const thisTest = { t: 'abac.security.policy.changed', ts: { $gte: testStartedAt } };
	let events = await eventsCol.find(thisTest, { sort: { ts: 1 } }).toArray();
	while (events.length < expected && Date.now() < deadline) {
		await new Promise((resolve) => setTimeout(resolve, 20));
		events = await eventsCol.find(thisTest, { sort: { ts: 1 } }).toArray();
	}
	return events;
};

beforeAll(async () => {
	sharedMongo = await acquireSharedInMemoryMongo('abac_security_policy_test');
	attributesCol = sharedMongo.db.collection('rocketchat_abac_attributes');
	policiesCol = sharedMongo.db.collection('rocketchat_abac_security_policies');
	roomsCol = sharedMongo.db.collection('rocketchat_room');
	usersCol = sharedMongo.db.collection('users');
	eventsCol = sharedMongo.db.collection('rocketchat_server_events');
	await policiesCol.createIndex({ active: 1 }, { unique: true, partialFilterExpression: { active: true } });
});

afterAll(async () => {
	await sharedMongo.cleanupDatabase();
	await sharedMongo.release();
});

beforeEach(async () => {
	await Promise.all([attributesCol, policiesCol, roomsCol, usersCol, eventsCol].map((col) => (col as Collection<Document>).deleteMany({})));
	mockSettingsSet.mockReset();
	mockBroadcast.mockReset();
	await usersCol.insertOne({ _id: 'lucas', username: 'lucas', abacAttributes: [{ key: 'classification', values: ['SECRET'] }] });
	testStartedAt = new Date();
});

describe('activating a security policy', () => {
	it('on an empty workspace generates one attribute per classification set and tag, and enables labels', async () => {
		const service = await startedService();
		const { summary, removedValues } = await service.activateSecurityPolicy(northShieldSpif, actor);

		expect(summary).toMatchObject({ name: 'NORTH SHIELD', version: '3', categories: 26 });
		expect(removedValues).toEqual([]);
		expect(await policiesCol.findOne({ active: true })).toMatchObject({
			description: { markingLanguages: ['en', 'fr'] },
			sizeBytes: Buffer.byteLength(northShieldSpif, 'utf8'),
		});
		expect((await attributesCol.find({}, { sort: { key: 1 } }).toArray()).map(({ key, rule }) => [key, rule])).toEqual([
			['administrative', 'informative'],
			['classification', 'ordered'],
			['handling', 'informative'],
			['operation', 'anyOf'],
			['releasable-to', 'anyOf'],
			['special-category', 'allOf'],
		]);
		expect(await policiesCol.countDocuments({ active: true })).toBe(1);
		expect(await service.getActiveSecurityPolicy()).toMatchObject({
			policyId: summary.id,
			active: true,
			uploadedBy: { username: 'admin' },
		});
		expect(await service.isExternalAttributeStore()).toBe(true);
		expect(mockBroadcast).toHaveBeenCalledWith('abac.securityPolicyChanged');
		expect(await policyEvents(1)).toEqual([
			expect.objectContaining({ data: expect.arrayContaining([{ key: 'change', value: 'activated' }]) }),
		]);
	});

	it('over hand-made attributes replaces them and clears room attributes and required attributes', async () => {
		await attributesCol.insertOne({ _id: 'dept', key: 'dept', values: ['eng'], _updatedAt: new Date() });
		await roomsCol.insertOne({ _id: 'r1', t: 'p', name: 'r1', abacAttributes: [{ key: 'dept', values: ['eng'] }] });
		const service = await startedService();

		await service.activateSecurityPolicy(northShieldSpif, actor);
		await new Promise((resolve) => setImmediate(resolve));

		expect(await attributesCol.findOne({ key: 'dept' })).toBeNull();
		expect((await roomsCol.findOne({ _id: 'r1' }))?.abacAttributes).toBeUndefined();
		expect(mockSettingsSet).toHaveBeenCalledWith('ABAC_Required_Attributes', []);
		expect(mockSettingsSet).toHaveBeenCalledWith('ABAC_Security_Policy_Id', '2.25.61167118399245373540641464296207614648.3.1');
		expect(mockSettingsSet).toHaveBeenCalledWith('ABAC_Security_Labels_In_Use', true);
	});

	it('with a newer version of the active policy keeps the room values it still defines and reports the others', async () => {
		const service = await startedService();
		await service.activateSecurityPolicy(northShieldSpif, actor);
		await roomsCol.insertMany([
			{
				_id: 'both',
				t: 'p',
				name: 'both',
				abacAttributes: [
					{ key: 'classification', values: ['SECRET'] },
					{ key: 'releasable-to', values: ['NSO', 'PRT'] },
				],
			},
			{ _id: 'portugalOnly', t: 'p', name: 'portugalOnly', abacAttributes: [{ key: 'releasable-to', values: ['PRT'] }] },
		]);

		const { removedValues } = await service.activateSecurityPolicy(withoutPortugal(version(4)), actor);

		expect(removedValues).toEqual([{ key: 'releasable-to', values: ['PRT'] }]);
		expect((await roomsCol.findOne({ _id: 'both' }))?.abacAttributes).toEqual([
			{ key: 'classification', values: ['SECRET'] },
			{ key: 'releasable-to', values: ['NSO'] },
		]);
		expect((await roomsCol.findOne({ _id: 'portugalOnly' }))?.abacAttributes).toEqual([]);
		expect((await attributesCol.findOne({ key: 'releasable-to' }))?.values).not.toContain('PRT');
		expect(await policiesCol.countDocuments()).toBe(2);
		expect(await policiesCol.countDocuments({ active: true })).toBe(1);
		expect((await policyEvents(2)).map(({ data }) => data.find(({ key }: { key: string }) => key === 'change')?.value)).toEqual([
			'activated',
			'replaced',
		]);
	});

	it.each([
		['the active version again', 3, 'same-as-active'],
		['an older version', 2, 'older-version'],
	])('refuses %s', async (_, olderOrSame, code) => {
		const service = await startedService();
		await service.activateSecurityPolicy(northShieldSpif, actor);

		await expect(service.activateSecurityPolicy(version(olderOrSame), actor)).rejects.toMatchObject({
			message: 'error-security-policy-invalid',
			details: expect.objectContaining({ code }),
		});
		expect(await service.checkSecurityPolicy(version(olderOrSame))).toMatchObject({ ok: false, error: { code } });
	});

	it('lists the generated attributes as assignable with the rule their values are met by', async () => {
		const service = await startedService();
		await service.activateSecurityPolicy(northShieldSpif, actor);
		await roomsCol.insertOne({ _id: 'r1', t: 'p', name: 'ops', abacAttributes: [] });

		const assignable = await service.listRoomAssignableAttributes('r1', actor, 'manage-abac-admin-rooms');

		expect(assignable.map(({ key, rule }) => [key, rule])).toEqual([
			['administrative', 'informative'],
			['classification', 'ordered'],
			['handling', 'informative'],
			['operation', 'anyOf'],
			['releasable-to', 'anyOf'],
			['special-category', 'allOf'],
		]);
		expect(assignable.find(({ key }) => key === 'classification')?.values).toEqual([
			'UNCLASSIFIED',
			'RESTRICTED',
			'CONFIDENTIAL',
			'SECRET',
			'TOP SECRET',
		]);
	});

	it('refuses a SPIF larger than the configured limit', async () => {
		settings.ABAC_Security_Labels_Max_SPIF_Size = 1;
		try {
			const service = await startedService();
			await expect(service.activateSecurityPolicy(northShieldSpif, actor)).rejects.toMatchObject({
				details: expect.objectContaining({ code: 'oversize' }),
			});
		} finally {
			delete settings.ABAC_Security_Labels_Max_SPIF_Size;
		}
	});

	it('refuses a SPIF that does not parse, and stores nothing', async () => {
		const service = await startedService();
		await expect(service.activateSecurityPolicy('<not-a-spif/>', actor)).rejects.toMatchObject({
			details: expect.objectContaining({ code: 'wrong-type' }),
		});
		expect(await policiesCol.countDocuments()).toBe(0);
		expect(await attributesCol.countDocuments()).toBe(0);
	});

	it('refuses while the Virtru PDP is selected', async () => {
		const service = await startedService();
		service.setPdpStrategy('virtru');
		await expect(service.activateSecurityPolicy(northShieldSpif, actor)).rejects.toThrow('error-security-policy-requires-local-pdp');
	});

	it('leaves exactly one active policy when two activations race', async () => {
		const service = await startedService();
		await service.activateSecurityPolicy(northShieldSpif, actor);
		await Promise.allSettled([service.activateSecurityPolicy(version(4), actor), service.activateSecurityPolicy(version(5), actor)]);
		expect(await policiesCol.countDocuments({ active: true })).toBe(1);
	});
});

describe('loading and removing the active security policy', () => {
	it('loads the active policy on another instance without clearing room attributes', async () => {
		await (await startedService()).activateSecurityPolicy(northShieldSpif, actor);
		mockSettingsSet.mockReset();
		await roomsCol.insertOne({ _id: 'r1', t: 'p', name: 'r1', abacAttributes: [{ key: 'classification', values: ['SECRET'] }] });

		const other = await startedService();
		const secret = { policyId: '2.25.61167118399245373540641464296207614648.3.1', classification: 4, categories: [] };

		expect((await other.decideLabelAccess(['lucas'], secret)).permit).toEqual(['lucas']);
		expect((await roomsCol.findOne({ _id: 'r1' }))?.abacAttributes).toHaveLength(1);
		expect(mockSettingsSet).not.toHaveBeenCalled();
	});

	it('makes labels unavailable when the stored policy no longer parses', async () => {
		await policiesCol.insertOne({
			_id: 'broken',
			policyId: '2.999',
			name: 'BROKEN',
			summary: { id: '2.999', name: 'BROKEN', classifications: 0, tagSets: 0, categories: 0, markings: 0 },
			xml: '<broken',
			active: true,
			uploadedAt: new Date(),
			uploadedBy: { _id: 'admin', username: 'admin' },
			_updatedAt: new Date(),
		});
		const service = await startedService();
		const label = { policyId: '2.999', classification: 1, categories: [] };
		expect((await service.decideLabelAccess(['lucas'], label)).noAnswer).toEqual(['lucas']);
	});

	it('deactivates: labels become unavailable, generated attributes go, room attributes are cleared', async () => {
		const service = await startedService();
		await service.activateSecurityPolicy(northShieldSpif, actor);
		await roomsCol.insertOne({ _id: 'r1', t: 'p', name: 'r1', abacAttributes: [{ key: 'classification', values: ['SECRET'] }] });

		await service.deactivateSecurityPolicy(actor);
		await new Promise((resolve) => setImmediate(resolve));

		expect(await policiesCol.countDocuments({ active: true })).toBe(0);
		expect(await attributesCol.countDocuments()).toBe(0);
		expect((await roomsCol.findOne({ _id: 'r1' }))?.abacAttributes).toBeUndefined();
		expect(await service.isExternalAttributeStore()).toBe(false);
		const secret = { policyId: '2.25.61167118399245373540641464296207614648.3.1', classification: 4, categories: [] };
		expect((await service.decideLabelAccess(['lucas'], secret)).noAnswer).toEqual(['lucas']);
		expect((await policyEvents(2)).at(-1)?.data).toEqual(expect.arrayContaining([{ key: 'change', value: 'deactivated' }]));

		expect(mockSettingsSet).toHaveBeenCalledWith('ABAC_Security_Labels_Enabled', false);
		expect(mockSettingsSet).toHaveBeenCalledWith('ABAC_Security_Policy_Id', '');

		await expect(service.deactivateSecurityPolicy(actor)).rejects.toThrow('error-security-policy-not-active');
	});
});

describe('replacing a policy with a version of itself', () => {
	it('recomputes the access requirement of messages labelled under it, once, and leaves other policies alone', async () => {
		const messagesCol = sharedMongo.db.collection('rocketchat_message');
		await messagesCol.deleteMany({});
		const policy = parseSpif(northShieldSpif);
		const label = labelFromJson(policy, { pol: 'NORTH SHIELD', cls: 'SECRET' });
		const stale = { ...accessRequirement(policy, label), required: ['stale'] };
		await messagesCol.insertMany([
			{ _id: 'm1', rid: 'r1', msg: 'a', securityLabel: label, securityAccess: stale },
			{ _id: 'm2', rid: 'r1', msg: 'b', securityLabel: { ...label, policyId: '9.9' }, securityAccess: stale },
		] as Document[]);

		const service = await startedService();
		await service.activateSecurityPolicy(northShieldSpif, actor);
		expect(await policiesCol.findOne({ active: true })).not.toHaveProperty('accessRecompute');

		await service.activateSecurityPolicy(version(4), actor);
		await service.recomputeSecurityAccess(1);

		expect((await messagesCol.findOne({ _id: 'm1' as any }))?.securityAccess).toEqual(accessRequirement(parseSpif(version(4)), label));
		expect((await messagesCol.findOne({ _id: 'm2' as any }))?.securityAccess).toEqual(stale);
		expect((await policiesCol.findOne({ active: true }))?.accessRecompute).toMatchObject({ lastMessageId: 'm1', doneAt: expect.any(Date) });
		expect(await service.recomputeSecurityAccess()).toBe(0);
	});
});

describe('XMPP peer clearances', () => {
	const peerEvents = async (expected: number) => {
		const deadline = Date.now() + 2000;
		let events = await eventsCol
			.find({ t: 'abac.xmpp.peer.clearance.changed', ts: { $gte: testStartedAt } }, { sort: { ts: 1 } })
			.toArray();
		while (events.length < expected && Date.now() < deadline) {
			await new Promise((resolve) => setTimeout(resolve, 20));
			events = await eventsCol.find({ t: 'abac.xmpp.peer.clearance.changed', ts: { $gte: testStartedAt } }, { sort: { ts: 1 } }).toArray();
		}
		return events;
	};

	beforeEach(async () => {
		await sharedMongo.db.collection('rocketchat_xmpp_peer_clearances').deleteMany({});
	});

	it('records a domain clearance in one spelling, tells every instance and audits it (security-labels R6)', async () => {
		const service = await startedService();
		await service.activateSecurityPolicy(northShieldSpif, actor);
		mockBroadcast.mockReset();

		const saved = await service.setXmppPeerClearance(' Peer.Example. ', { classification: ['SECRET'] }, actor);

		expect(saved).toMatchObject({ _id: 'peer.example', abacAttributes: [{ key: 'classification', values: ['SECRET'] }] });
		expect(await service.listXmppPeerClearances()).toEqual([expect.objectContaining({ _id: 'peer.example' })]);
		expect(mockBroadcast).toHaveBeenCalledWith('abac.xmppPeerClearancesChanged');
		const [event] = await peerEvents(1);
		expect(event.data).toEqual(
			expect.arrayContaining([
				{ key: 'domain', value: 'peer.example' },
				{ key: 'change', value: 'set' },
				{ key: 'previous', value: null },
			]),
		);
	});

	it('removes a clearance, leaving the domain cleared for nothing (security-labels R5)', async () => {
		const service = await startedService();
		await service.activateSecurityPolicy(northShieldSpif, actor);
		await service.setXmppPeerClearance('peer.example', { classification: ['SECRET'] }, actor);

		await service.removeXmppPeerClearance('PEER.example', actor);

		expect(await service.listXmppPeerClearances()).toEqual([]);
		const events = await peerEvents(2);
		expect(events[1].data).toEqual(
			expect.arrayContaining([
				{ key: 'change', value: 'removed' },
				{ key: 'current', value: null },
			]),
		);
	});

	it("gives a domain's remote users what it is cleared for, and takes it away with the clearance (security-labels ADR SL-0003)", async () => {
		await sharedMongo.db.collection('users').insertMany([
			{ _id: 'xmpp-ana', username: 'ana@peer.example', xmppFederation: { version: 1, jid: 'ana@peer.example', origin: 'peer.example' } },
			{ _id: 'xmpp-bo', username: 'bo@other.example', xmppFederation: { version: 1, jid: 'bo@other.example', origin: 'other.example' } },
		] as Document[]);
		const service = await startedService();
		await service.activateSecurityPolicy(northShieldSpif, actor);

		await service.setXmppPeerClearance('peer.example', { classification: ['SECRET'] }, actor);
		expect((await usersCol.findOne({ _id: 'xmpp-ana' }))?.abacAttributes).toEqual([{ key: 'classification', values: ['SECRET'] }]);
		expect(await usersCol.findOne({ _id: 'xmpp-bo' })).not.toHaveProperty('abacAttributes');

		await service.removeXmppPeerClearance('peer.example', actor);
		expect(await usersCol.findOne({ _id: 'xmpp-ana' })).not.toHaveProperty('abacAttributes');
		await usersCol.deleteMany({ _id: { $in: ['xmpp-ana', 'xmpp-bo'] } });
	});

	it('refuses a clearance without an active policy, for an undefined attribute, or for something that is not a domain', async () => {
		const service = await startedService();
		await expect(service.setXmppPeerClearance('peer.example', { classification: ['SECRET'] }, actor)).rejects.toThrow(
			'error-security-policy-not-active',
		);
		await service.activateSecurityPolicy(northShieldSpif, actor);
		await expect(service.setXmppPeerClearance('peer.example', { 'no-such-key': ['x'] }, actor)).rejects.toThrow();
		await expect(service.setXmppPeerClearance('user@peer.example', { classification: ['SECRET'] }, actor)).rejects.toThrow(
			'error-xmpp-peer-domain-invalid',
		);
		await expect(service.setXmppPeerClearance('a..b', { classification: ['SECRET'] }, actor)).rejects.toThrow(
			'error-xmpp-peer-domain-invalid',
		);
		expect(await service.listXmppPeerClearances()).toEqual([]);
	});
});
