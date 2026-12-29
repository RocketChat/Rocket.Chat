import * as assert from 'node:assert';
import { after, beforeEach, describe, it } from 'node:test';

import { AppObjectRegistry } from '../../AppObjectRegistry.js';
import { AppAccessors } from '../../lib/accessors/mod.js';
import handleScheduler from '../scheduler-handler.js';
import { createMockApp, createMockRequest } from './helpers/mod.js';

describe('handlers > scheduler', () => {
	const mockAppAccessors = new AppAccessors(() =>
		Promise.resolve({
			id: 'mockId',
			result: {},
			jsonrpc: '2.0' as const,
			serialize: () => '',
		}),
	);

	const mockApp = createMockApp();

	beforeEach(() => {
		AppObjectRegistry.clear();
		AppObjectRegistry.set('app', mockApp);
		mockAppAccessors.getConfigurationExtend().scheduler.registerProcessors([
			{
				id: 'mockId',
				processor: () => Promise.resolve(),
			},
		]);
	});

	after(() => {
		AppObjectRegistry.clear();
	});

	it('correctly executes a request to a processor', async () => {
		const result = await handleScheduler(createMockRequest({ method: 'scheduler:mockId', params: [{}] }));

		assert.deepStrictEqual(result, null);
	});

	it('logs why a processor failed without logging what the thrown error carries', async () => {
		const sentinel = 'SENTINEL-job-data';
		mockAppAccessors.getConfigurationExtend().scheduler.registerProcessors([
			{
				id: 'failing',
				processor: () => Promise.reject(Object.assign(new Error('job failed'), { data: sentinel })),
			},
		]);
		const request = createMockRequest({ method: 'scheduler:failing', params: [{}] });

		await handleScheduler(request);

		const logged = JSON.stringify(request.context.logger.getEntries());
		assert.ok(!logged.includes(sentinel), 'the fields of the thrown error are not logged');
		assert.match(logged, /Job processor was unsuccessful/);
		assert.match(logged, /job failed/);
	});

	it('logs that a processor failed when it rejects with nothing', async () => {
		mockAppAccessors.getConfigurationExtend().scheduler.registerProcessors([
			{
				id: 'failing',
				processor: () => Promise.reject(undefined),
			},
		]);
		const request = createMockRequest({ method: 'scheduler:failing', params: [{}] });

		await handleScheduler(request).catch(() => undefined);

		assert.match(JSON.stringify(request.context.logger.getEntries()), /Job processor was unsuccessful/);
	});
});
