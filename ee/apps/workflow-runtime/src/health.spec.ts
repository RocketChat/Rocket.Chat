import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';

import { createHealthServer } from './health';

describe('GET /health', () => {
	jest.setTimeout(60_000);

	let mongo: MongoMemoryServer;
	let client: MongoClient;
	let app: ReturnType<typeof createHealthServer>;
	const nodeList = jest.fn();
	const isTransporterConnected = jest.fn();

	const probe = () => fetch(`http://127.0.0.1:${(app.server?.address() as AddressInfo).port}/health`);

	beforeAll(async () => {
		mongo = await MongoMemoryServer.create();
		client = await MongoClient.connect(mongo.getUri());

		app = createHealthServer({ nodeList, isTransporterConnected, db: client.db() }).listen(0);
		await once(app.server as Server, 'listening');
	});

	beforeEach(() => {
		nodeList.mockResolvedValue([]);
		isTransporterConnected.mockResolvedValue(true);
	});

	afterAll(async () => {
		app.server?.close();
		await client.close();
		await mongo.stop();
	});

	it('should answer 200 when it reaches the broker and MongoDB', async () => {
		expect((await probe()).status).toBe(200);
	});

	it('should answer 500 when the broker check fails', async () => {
		nodeList.mockRejectedValue(new Error('broker is down'));

		expect((await probe()).status).toBe(500);
	});

	it('should answer 500 when the transporter is disconnected, although the node list resolves', async () => {
		isTransporterConnected.mockResolvedValue(false);

		expect((await probe()).status).toBe(500);
	});

	it('should answer 500 when the MongoDB ping fails', async () => {
		await mongo.stop();

		expect((await probe()).status).toBe(500);
	});
});
