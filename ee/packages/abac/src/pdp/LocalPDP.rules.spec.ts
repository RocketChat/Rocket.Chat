import type { IAbacAttributeDefinition, IRoom, IUser } from '@rocket.chat/core-typings';
import type { Collection } from 'mongodb';

import { LocalPDP } from './LocalPDP';
import type { AttributeRules } from '../helper';
import { acquireSharedInMemoryMongo, type SharedMongoConnection } from '../test-helpers/mongoMemoryServer';

jest.mock('@rocket.chat/core-services', () => ({
	...jest.requireActual('@rocket.chat/core-services'),
	LDAPEnterprise: { syncUsersAbacAttributesByIds: jest.fn() },
}));

const rules: AttributeRules = new Map([
	['classification', { rule: 'ordered', values: ['UNCLASSIFIED', 'RESTRICTED', 'CONFIDENTIAL', 'SECRET', 'TOP SECRET'] }],
	['special-category', { rule: 'allOf', values: ['CRYPTO', 'INTEL', 'TARGETING'] }],
	['releasable-to', { rule: 'anyOf', values: ['NSO', 'PARTNERS', 'BRA', 'FRA', 'PRT', 'JPN'] }],
	['administrative', { rule: 'informative', values: ['STAFF', 'MEDICAL'] }],
]);

const people: Record<string, IAbacAttributeDefinition[]> = {
	ana: [
		{ key: 'classification', values: ['TOP SECRET'] },
		{ key: 'special-category', values: ['CRYPTO', 'INTEL'] },
		{ key: 'releasable-to', values: ['NSO', 'BRA'] },
	],
	lucas: [
		{ key: 'classification', values: ['SECRET'] },
		{ key: 'special-category', values: ['INTEL'] },
		{ key: 'releasable-to', values: ['NSO'] },
	],
	sofia: [
		{ key: 'classification', values: ['CONFIDENTIAL'] },
		{ key: 'releasable-to', values: ['NSO', 'PRT'] },
	],
	kenji: [
		{ key: 'classification', values: ['RESTRICTED'] },
		{ key: 'releasable-to', values: ['PARTNERS', 'JPN'] },
	],
	noah: [],
	cosmo: [{ key: 'classification', values: ['COSMIC'] }],
};
const everyone = Object.keys(people);

let sharedMongo: SharedMongoConnection;
let usersCol: Collection<Pick<IUser, '_id' | 'username' | 'type' | 'roles' | 'active' | 'abacAttributes' | '__rooms'>>;
let roomsCol: Collection<Pick<IRoom, '_id' | 't' | 'name' | 'abacAttributes'>>;

const pdp = new LocalPDP(false, rules);
const subjects = (ids: string[]) => ids.map((_id) => ({ _id, username: _id, abacAttributes: people[_id] }));

beforeAll(async () => {
	sharedMongo = await acquireSharedInMemoryMongo('abac_local_pdp_rules_test');
	usersCol = sharedMongo.db.collection('users');
	roomsCol = sharedMongo.db.collection('rocketchat_room');
});

afterAll(async () => {
	await sharedMongo.cleanupDatabase();
	await sharedMongo.release();
});

beforeEach(async () => {
	await usersCol.deleteMany({});
	await roomsCol.deleteMany({});
	await usersCol.insertMany(
		Object.entries(people).map(([_id, abacAttributes]) => ({
			_id,
			username: _id,
			type: 'user',
			roles: [],
			active: true,
			__rooms: ['r1'],
			...(abacAttributes.length && { abacAttributes }),
		})),
	);
});

const compliantWith = async (attributes: IAbacAttributeDefinition[], evaluator = pdp) =>
	(await evaluator.evaluateSubjectsAgainstAttributes(subjects(everyone), attributes, { _id: 'r1' })).compliant.sort();

describe('LocalPDP attribute rules: who a room admits', () => {
	it.each([
		['ordered: SECRET or above', [{ key: 'classification', values: ['SECRET'] }], ['ana', 'lucas']],
		['ordered: the strictest of several values', [{ key: 'classification', values: ['RESTRICTED', 'TOP SECRET'] }], ['ana']],
		['ordered: a level the definition does not know admits no one', [{ key: 'classification', values: ['COSMIC'] }], []],
		['anyOf: one value is enough', [{ key: 'releasable-to', values: ['NSO', 'PARTNERS'] }], ['ana', 'kenji', 'lucas', 'sofia']],
		['allOf: every value is needed', [{ key: 'special-category', values: ['CRYPTO', 'INTEL'] }], ['ana']],
		['informative: never excludes', [{ key: 'administrative', values: ['STAFF'] }], everyone.slice().sort()],
		[
			'all rules together',
			[
				{ key: 'classification', values: ['CONFIDENTIAL'] },
				{ key: 'special-category', values: ['INTEL'] },
				{ key: 'releasable-to', values: ['NSO'] },
				{ key: 'administrative', values: ['MEDICAL'] },
			],
			['ana', 'lucas'],
		],
	])('%s', async (_, attributes, expected) => {
		expect(await compliantWith(attributes)).toEqual(expected);
	});

	it('keeps evaluating attributes without a rule as allOf', async () => {
		expect(await compliantWith([{ key: 'releasable-to', values: ['NSO', 'PRT'] }], new LocalPDP())).toEqual(['sofia']);
	});

	it('grants room access by the same rules', async () => {
		const room = { _id: 'r1', abacAttributes: [{ key: 'classification', values: ['SECRET'] }] };
		await expect(pdp.canAccessObject(room, { _id: 'lucas' })).resolves.toEqual({ granted: true });
		await expect(pdp.canAccessObject(room, { _id: 'sofia' })).resolves.toMatchObject({ granted: false, userToRemove: { _id: 'sofia' } });
	});

	it('lists the members a change of room attributes would remove', async () => {
		const removed = await pdp.onRoomAttributesChanged({ _id: 'r1', t: 'p', abacAttributes: [] }, [
			{ key: 'classification', values: ['CONFIDENTIAL'] },
			{ key: 'releasable-to', values: ['NSO'] },
		]);
		expect(removed.map(({ _id }) => _id).sort()).toEqual(['cosmo', 'kenji', 'noah']);
	});
});

describe('LocalPDP attribute rules: which rooms a person may stay in', () => {
	const rooms = {
		secret: [{ key: 'classification', values: ['SECRET'] }],
		topSecret: [{ key: 'classification', values: ['TOP SECRET'] }],
		partnersOrFrance: [{ key: 'releasable-to', values: ['PARTNERS', 'FRA'] }],
		crypto: [{ key: 'special-category', values: ['CRYPTO'] }],
		staffOnly: [{ key: 'administrative', values: ['STAFF'] }],
	};

	beforeEach(async () => {
		await roomsCol.insertMany(Object.entries(rooms).map(([_id, abacAttributes]) => ({ _id, t: 'p', name: _id, abacAttributes })));
	});

	it.each([
		['lucas', ['secret', 'staffOnly']],
		['kenji', ['partnersOrFrance', 'staffOnly']],
		['ana', ['crypto', 'secret', 'staffOnly', 'topSecret']],
		['noah', ['staffOnly']],
		['cosmo', ['staffOnly']],
	])('%s', async (id, expected) => {
		const evaluation = await pdp.evaluateSubjectAgainstRooms(
			subjects([id])[0],
			Object.keys(rooms).map((_id) => ({ _id, abacAttributes: rooms[_id as keyof typeof rooms] })),
		);
		expect(evaluation.compliant.sort()).toEqual(expected);
		expect(evaluation.nonCompliant.sort()).toEqual(
			Object.keys(rooms)
				.filter((room) => !expected.includes(room))
				.sort(),
		);
	});

	it('finds the rooms a person no longer meets after their attributes change', async () => {
		const user = { _id: 'lucas', __rooms: Object.keys(rooms) } as IUser;
		const lost = await pdp.onSubjectAttributesChanged(user, [
			{ key: 'classification', values: ['CONFIDENTIAL'] },
			{ key: 'releasable-to', values: ['FRA'] },
		]);
		expect(lost.map(({ _id }) => _id).sort()).toEqual(['crypto', 'secret', 'topSecret']);
	});
});

describe('LocalPDP.needsEvaluation', () => {
	it('follows the rule-aware answer when the service gives one', () => {
		expect(pdp.needsEvaluation({ added: true, removed: false, tightened: false })).toBe(false);
		expect(pdp.needsEvaluation({ added: false, removed: true, tightened: true })).toBe(true);
		expect(pdp.needsEvaluation({ added: true, removed: false })).toBe(true);
	});
});

describe('LocalPDP attribute rules: what a creator restricted to their own attributes may assign', () => {
	const restricted = new LocalPDP(true, rules);
	const definitions = Array.from(rules, ([key, { values }]) => ({ key, values }));

	it('offers every level of an ordered attribute up to the highest one held, and only held values of the others', async () => {
		await expect(restricted.filterAssignableAttributes(definitions, { _id: 'lucas', username: 'lucas' })).resolves.toEqual([
			{ key: 'classification', values: ['UNCLASSIFIED', 'RESTRICTED', 'CONFIDENTIAL', 'SECRET'] },
			{ key: 'special-category', values: ['INTEL'] },
			{ key: 'releasable-to', values: ['NSO'] },
		]);
	});

	it('refuses a level above the highest one held, and accepts any below it', async () => {
		await expect(
			restricted.findUnassignableValues([{ key: 'classification', values: ['TOP SECRET'] }], { _id: 'lucas', username: 'lucas' }),
		).resolves.toEqual([{ key: 'classification', values: ['TOP SECRET'] }]);
		await expect(
			restricted.findUnassignableValues([{ key: 'classification', values: ['RESTRICTED'] }], { _id: 'lucas', username: 'lucas' }),
		).resolves.toEqual([]);
	});

	it('offers no level to someone whose level the policy does not know', async () => {
		await expect(restricted.filterAssignableAttributes(definitions, { _id: 'cosmo', username: 'cosmo' })).resolves.toEqual([]);
	});
});
