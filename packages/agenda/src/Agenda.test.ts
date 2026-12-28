import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { MongoClient } from 'mongodb';
import type { Db } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';

import { Agenda } from './Agenda.js';

const COLLECTION = 'jobs';
const EVERY_DAY = '0 3 * * *';

describe('Agenda recurring jobs', () => {
	let server: MongoMemoryReplSet;
	let client: MongoClient;
	let db: Db;
	let instances: Agenda[] = [];

	const startInstances = async (count: number) => {
		instances = Array.from({ length: count }, () => new Agenda({ mongo: db, db: { collection: COLLECTION }, processEvery: '1 hour' }));
		await Promise.all(instances.map((instance) => instance.start()));
	};

	before(async () => {
		server = await MongoMemoryReplSet.create({ replSet: { storageEngine: 'wiredTiger' } });
		client = await MongoClient.connect(server.getUri());
		db = client.db('agenda_test');
	});

	afterEach(async () => {
		await Promise.all(instances.map((instance) => instance.stop()));
		await db.dropDatabase();
	});

	after(async () => {
		await client.close();
		await server.stop();
	});

	it('should keep one copy of each job when many instances register them at the same time', async () => {
		const names = Array.from({ length: 50 }, (_, index) => `job-${index}`);
		await startInstances(5);

		for (let round = 0; round < 10; round++) {
			await db.collection(COLLECTION).deleteMany({});
			await Promise.all(instances.flatMap((instance) => names.map((name) => instance.every(EVERY_DAY, name, {}, {}))));

			const jobs = await db.collection(COLLECTION).find().toArray();
			assert.deepEqual(jobs.map(({ name }) => name).sort(), [...names].sort());
		}
	});

	it('should start and update a job when the collection already has copies of it', async () => {
		const nextRunAt = new Date(Date.now() + 86_400_000);
		await db.collection(COLLECTION).insertMany([1, 2].map(() => ({ name: 'old-job', type: 'single', nextRunAt })));
		await startInstances(1);

		await instances[0].every(EVERY_DAY, 'old-job', {}, {});

		assert.equal(await db.collection(COLLECTION).countDocuments({ name: 'old-job' }), 2);
		assert.equal(await db.collection(COLLECTION).countDocuments({ name: 'old-job', repeatInterval: EVERY_DAY }), 1);
	});
});
