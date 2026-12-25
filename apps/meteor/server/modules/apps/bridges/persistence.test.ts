import { after, before, beforeEach, describe, it } from 'node:test';

import { AppsPersistenceModel } from '@rocket.chat/models';
import { expect } from 'chai';
import type { Collection } from 'mongodb';
import { MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';

import { AppPersistenceBridge } from './persistence';

const room = { model: 'room', id: 'room-id' };
const user = { model: 'user', id: 'user-id' };

describe('AppPersistenceBridge.updateByAssociations', () => {
	let server: MongoMemoryServer;
	let client: MongoClient;
	let collection: Collection;
	let bridge: any;

	const stored = () => collection.find({}, { projection: { _id: 0, appId: 1, associations: 1, data: 1 } }).toArray();

	before(async () => {
		server = await MongoMemoryServer.create();
		client = await MongoClient.connect(server.getUri());
		const db = client.db('apps_persistence_test');
		const model = new AppsPersistenceModel(db);
		await model.createIndexes();
		collection = db.collection('rocketchat_apps_persistence');
		bridge = new AppPersistenceBridge({ debugLog: () => undefined, getPersistenceModel: () => model } as any);
	});

	after(async () => {
		await client?.close();
		await server?.stop();
	});

	beforeEach(async () => {
		await collection.deleteMany({});
	});

	[false, true].forEach((upsert) => {
		it(`updates the record when the associations are in a different order (upsert: ${upsert})`, async () => {
			await bridge.createWithAssociations({ v: 1 }, [room, user], 'app-id');

			await bridge.updateByAssociations([user, room], { v: 2 }, upsert, 'app-id');

			expect(await stored()).to.deep.equal([{ appId: 'app-id', associations: [room, user], data: { v: 2 } }]);
		});
	});

	it('updates the record when the associations are in the same order', async () => {
		await bridge.createWithAssociations({ v: 1 }, [room, user], 'app-id');

		await bridge.updateByAssociations([room, user], { v: 2 }, false, 'app-id');

		expect(await stored()).to.deep.equal([{ appId: 'app-id', associations: [room, user], data: { v: 2 } }]);
	});

	[false, true].forEach((upsert) => {
		it(`updates the record with the same order when the associations are stored in both orders (upsert: ${upsert})`, async () => {
			await bridge.createWithAssociations({ v: 'old' }, [room, user], 'app-id');
			await bridge.createWithAssociations({ v: 'current' }, [user, room], 'app-id');

			await bridge.updateByAssociations([user, room], { v: 'new' }, upsert, 'app-id');

			expect(await stored()).to.have.deep.members([
				{ appId: 'app-id', associations: [room, user], data: { v: 'old' } },
				{ appId: 'app-id', associations: [user, room], data: { v: 'new' } },
			]);
		});
	});

	[
		['only some of the associations of the record', [room]],
		['more associations than the record has', [room, user, { model: 'misc', id: 'misc-id' }]],
		['one association of the record repeated', [room, room]],
		['no associations', []],
	].forEach(([description, associations]) => {
		it(`does not update the record when given ${description}`, async () => {
			await bridge.createWithAssociations({ v: 1 }, [room, user], 'app-id');

			await bridge.updateByAssociations(associations, { v: 2 }, false, 'app-id');

			expect(await stored()).to.deep.equal([{ appId: 'app-id', associations: [room, user], data: { v: 1 } }]);
		});
	});

	it('does not update the record of another app', async () => {
		await bridge.createWithAssociations({ v: 1 }, [room, user], 'app-id');

		await bridge.updateByAssociations([user, room], { v: 2 }, false, 'other-app-id');

		expect(await stored()).to.deep.equal([{ appId: 'app-id', associations: [room, user], data: { v: 1 } }]);
	});

	// MongoDB derives fields of the created record from the filter, differently for each of these sizes.
	[[room, user], [room], []].forEach((associations) => {
		it(`creates one record with ${associations.length} associations and updates it afterwards when upserting`, async () => {
			const id = await bridge.updateByAssociations(associations, { v: 1 }, true, 'app-id');
			await bridge.updateByAssociations(associations, { v: 2 }, true, 'app-id');

			expect(id).to.be.a('string').that.is.not.empty;
			expect(await stored()).to.deep.equal([{ appId: 'app-id', associations, data: { v: 2 } }]);
		});
	});
});
