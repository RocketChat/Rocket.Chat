import type { IAbacAttributeDefinition, IMessage } from '@rocket.chat/core-typings';
import { isReadableBy, readableClause, withReader } from '@rocket.chat/models';
import { accessRequirement, attributesFromPolicy, parseSpif } from '@rocket.chat/security-labels';
import { labelFromJson, northShieldMatrix, northShieldSpif } from '@rocket.chat/security-labels/testing';
import type { JsonLabel } from '@rocket.chat/security-labels/testing';
import type { Collection } from 'mongodb';

import { LocalPDP } from './pdp/LocalPDP';
import { acquireSharedInMemoryMongo, type SharedMongoConnection } from './test-helpers/mongoMemoryServer';

const policy = parseSpif(northShieldSpif);
const attributes = attributesFromPolicy(policy);
const pdp = new LocalPDP(false, new Map(), policy);

const attributesFromJson = (json: JsonLabel | null): IAbacAttributeDefinition[] =>
	json
		? [
				...(json.cls ? [{ key: 'classification', values: [json.cls] }] : []),
				...(json.catl ?? []).map(({ name, vals }) => ({
					key: attributes.find((attribute) => attribute.name === name)?.key ?? name,
					values: vals,
				})),
			]
		: [];

type StoredMessage = Pick<IMessage, '_id' | 'rid' | 'msg' | 'securityLabel' | 'securityAccess' | 'tmid'>;

const labelled = (_id: string, json: JsonLabel): StoredMessage => {
	const label = labelFromJson(policy, json);
	return { _id, rid: 'r1', msg: _id, securityLabel: label, securityAccess: accessRequirement(policy, label) };
};

const messages: StoredMessage[] = [
	{ _id: 'plain-1', rid: 'r1', msg: 'plain' },
	{ _id: 'plain-2', rid: 'r1', msg: 'plain', tmid: 'L1' },
	...northShieldMatrix.decisions.map(({ id, label }) => labelled(id, label)),
	{ ...labelled('no-requirement', { pol: 'NORTH SHIELD', cls: 'UNCLASSIFIED' }), securityAccess: undefined },
	{
		...labelled('other-policy', { pol: 'NORTH SHIELD', cls: 'UNCLASSIFIED' }),
		securityAccess: { ...accessRequirement(policy, labelFromJson(policy, { pol: 'NORTH SHIELD', cls: 'UNCLASSIFIED' })), policyId: '9.9' },
	},
];

let sharedMongo: SharedMongoConnection;
let messagesCol: Collection<StoredMessage>;

const ids = async (query: object) => (await messagesCol.find(query, { projection: { _id: 1 } }).toArray()).map(({ _id }) => _id).sort();

beforeAll(async () => {
	sharedMongo = await acquireSharedInMemoryMongo('abac_reader_filter_test');
	messagesCol = sharedMongo.db.collection('rocketchat_message');
	await messagesCol.insertMany(messages.map((message) => JSON.parse(JSON.stringify(message))));
});

afterAll(async () => {
	await sharedMongo.cleanupDatabase();
	await sharedMongo.release();
});

describe('message reader filter', () => {
	it.each(northShieldMatrix.people.map((person) => [person.id, person] as const))(
		'returns %s exactly the unlabelled messages and the labels the matrix permits',
		async (_name, person) => {
			const access = pdp.readerAccessOf({ abacAttributes: attributesFromJson(person.clearance) }) ?? [];
			const permitted = northShieldMatrix.decisions.filter(({ expected }) => expected[person.id].decision === 'permit').map(({ id }) => id);

			expect(await ids(withReader({ rid: 'r1' }, access))).toEqual(['plain-1', 'plain-2', ...permitted].sort());
		},
	);

	it.each(northShieldMatrix.people.map((person) => [person.id, person] as const))(
		'decides for %s in memory what the query decides',
		async (_name, person) => {
			const access = pdp.readerAccessOf({ abacAttributes: attributesFromJson(person.clearance) }) ?? [];

			expect(
				messages
					.filter((message) => isReadableBy(message, access))
					.map(({ _id }) => _id)
					.sort(),
			).toEqual(await ids(withReader({ rid: 'r1' }, access)));
		},
	);

	it('hides labelled messages from a reader without clearance, and those with no requirement or under another policy from everyone', async () => {
		expect(await ids(withReader({ rid: 'r1' }, []))).toEqual(['plain-1', 'plain-2']);

		const ana = northShieldMatrix.people.find(({ id }) => id === 'ana');
		const access = pdp.readerAccessOf({ abacAttributes: attributesFromJson(ana?.clearance ?? null) }) ?? [];
		const read = await ids(withReader({ rid: 'r1' }, access));
		expect(read).not.toContain('no-requirement');
		expect(read).not.toContain('other-policy');
	});

	it('reads everything for the server and for a workspace without labels', async () => {
		expect(await ids(withReader({ rid: 'r1' }, 'system'))).toHaveLength(messages.length);
		expect(await ids(withReader({ rid: 'r1' }, 'unrestricted'))).toHaveLength(messages.length);
	});

	it('keeps the conditions a query already combines', async () => {
		const query = withReader({ rid: 'r1', $and: [{ tmid: 'L1' }], $or: [{ msg: 'plain' }, { msg: 'other' }] }, []);

		expect(query.$and).toEqual([{ tmid: 'L1' }, readableClause([])]);
		expect(await ids(query)).toEqual(['plain-2']);
	});
});
