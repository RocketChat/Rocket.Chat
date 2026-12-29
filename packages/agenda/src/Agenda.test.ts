import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import type { Collection } from 'mongodb';
import { MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server-core';

import { Agenda } from './Agenda.js';
import { Job } from './Job.js';

const minutesAgo = (minutes: number): Date => new Date(Date.now() - minutes * 60 * 1000);

describe('Agenda', () => {
	let mongo: MongoMemoryServer;
	let client: MongoClient;
	let collection: Collection;
	let agenda: Agenda;
	const processor = mock.fn();

	before(async () => {
		mongo = await MongoMemoryServer.create();
		client = await MongoClient.connect(mongo.getUri());
		collection = client.db().collection('jobs');
	});

	after(async () => {
		await client?.close();
		await mongo?.stop();
	});

	beforeEach(async () => {
		processor.mock.resetCalls();
		await collection.insertOne({ name: 'job', repeatInterval: '0 0 1 0 *', nextRunAt: minutesAgo(1), lockedAt: null });

		agenda = new Agenda({ mongo: client.db(), db: { collection: 'jobs' }, defaultConcurrency: 1, processEvery: '1 minute' });
		agenda.define('job', async () => processor());
	});

	afterEach(async () => {
		await agenda.stop();
		mock.restoreAll();
		await collection.deleteMany({});
	});

	const startWithFailingSave = async (saveIndex: number): Promise<void> => {
		mock.method(Job.prototype, 'save').mock.mockImplementationOnce(() => Promise.reject(new Error('not primary')), saveIndex);

		const failed = new Promise((resolve) => agenda.once('error', resolve));
		await agenda.start();
		await failed;
	};

	const runAgainAfterLockExpires = async (): Promise<void> => {
		const completed = once(agenda, 'complete', { signal: AbortSignal.timeout(2000) });
		await collection.updateOne({ name: 'job' }, { $set: { nextRunAt: minutesAgo(1), lockedAt: minutesAgo(11) } });
		agenda.processJobs();
		await completed;
	};

	it('should skip only the current run when the save at the start fails', async () => {
		await startWithFailingSave(0);
		assert.equal(processor.mock.callCount(), 0);

		await runAgainAfterLockExpires();
		assert.equal(processor.mock.callCount(), 1);
	});

	it('should run the job again when the save at the end fails', async () => {
		await startWithFailingSave(1);
		assert.equal(processor.mock.callCount(), 1);

		await runAgainAfterLockExpires();
		assert.equal(processor.mock.callCount(), 2);
	});

	it('should run other jobs while one that outlived its lock deadline is still running', async () => {
		const gate = new EventEmitter();
		const unblocked = once(gate, 'unblock');
		agenda.define('job', async () => {
			await unblocked;
		});
		agenda.define('other', async () => processor());

		const started = once(agenda, 'start:job');
		await agenda.start();
		await started;

		try {
			await collection.updateOne({ name: 'job' }, { $set: { nextRunAt: minutesAgo(2), lockedAt: minutesAgo(11) } });
			const completed = once(agenda, 'complete:other', { signal: AbortSignal.timeout(2000) });
			await collection.insertOne({ name: 'other', nextRunAt: new Date(Date.now() + 300), lockedAt: null });
			agenda.processJobs();
			await completed;
			assert.equal(processor.mock.callCount(), 1);
		} finally {
			const finished = once(agenda, 'complete:job');
			gate.emit('unblock');
			await finished;
		}
	});
});
