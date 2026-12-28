import * as assert from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';

import { ILivechatAgentStatus } from '@rocket.chat/core-typings';

const triggerEvent = mock.fn(async (_event: string, _context: unknown) => undefined);
const memberships = mock.fn(async () => [{ departmentId: 'sales' }, { departmentId: 'support' }, { departmentId: 'sales' }]);
const findByAgentId = mock.fn((_id: string) => ({ toArray: memberships }));
const getListeners = mock.fn(() => ['app']);
const getManager = () => ({ getListenerManager: () => ({ getListeners }) });
const event = 'IPostLivechatAvailabilityChanged';
let modifiedCount = 0;
let hoursEnabled = false;
const update = async () => ({ modifiedCount });
const agents = () => ({ toArray: async () => [{ _id: 'first' }, { _id: 'second' }] });

describe('livechat availability invalidations', () => {
	before(() => {
		mock.module('@rocket.chat/apps', { exports: { Apps: { self: { triggerEvent, isLoaded: () => true, getManager } }, AppEvents: { [event]: event } } });
		mock.module('@rocket.chat/models', {
			exports: {
				LivechatDepartmentAgents: { findByAgentId },
				Users: {
					setLivechatStatusActiveBasedOnBusinessHours: update,
					setLivechatStatus: update,
					setLivechatStatusIf: update,
					updateLivechatStatusByAgentIds: update,
					findOnlineButNotAvailableAgents: agents,
					findAgentsAvailableWithoutBusinessHours: agents,
				},
			},
		});
		mock.module('../callbacks', { exports: { callbacks: { runAsync: mock.fn() } } });
		mock.module('../notifyListener', { exports: { notifyOnUserChange: mock.fn(), notifyOnUserChangeAsync: mock.fn() } });
		mock.module('./business-hour', { exports: {} });
		mock.module('../../settings', { exports: { settings: { get: () => hoursEnabled } } });
		mock.module('./business-hour/closeBusinessHour', { exports: {} });
		mock.module('./business-hour/LivechatBusinessHours', { exports: {} });
		mock.module('./RoutingManager', { exports: {} });
		mock.module('./logger', { exports: { livechatLogger: { error: mock.fn() } } });
	});
	after(() => mock.restoreAll());

	it('notifies only when login restores availability with or without business hours', async () => {
		const { BusinessHourManager } = await import('./business-hour/BusinessHourManager');
		const manager = new BusinessHourManager({} as ConstructorParameters<typeof BusinessHourManager>[0]);
		manager.registerBusinessHourBehavior({ changeAgentActiveStatus: update } as Parameters<typeof manager.registerBusinessHourBehavior>[0]);
		for (hoursEnabled of [false, true]) {
			triggerEvent.mock.resetCalls();
			modifiedCount = 0;
			await manager.onLogin('first');
			modifiedCount = 1;
			await manager.onLogin('first');
			await new Promise<void>((resolve) => setImmediate(resolve));
			assert.deepEqual(triggerEvent.mock.calls.map(({ arguments: args }) => args), [
				[event, { reason: 'agent-status', departmentIds: ['sales', 'support'] }],
			]);
		}
	});

	it('invalidates after manual and conditional status writes only when modified', async () => {
		const { setUserStatusLivechat, setUserStatusLivechatIf } = await import('./utils');
		for (const setStatus of [setUserStatusLivechat, setUserStatusLivechatIf]) {
			triggerEvent.mock.resetCalls();
			findByAgentId.mock.resetCalls();
			modifiedCount = 0;
			await setStatus('first', ILivechatAgentStatus.AVAILABLE);
			assert.equal(triggerEvent.mock.callCount(), 0);
			assert.equal(findByAgentId.mock.callCount(), 0);
			modifiedCount = 1;
			await setStatus('first', ILivechatAgentStatus.AVAILABLE);
			await new Promise<void>((resolve) => setImmediate(resolve));
			assert.deepEqual(triggerEvent.mock.calls.map(({ arguments: args }) => args), [
				[event, { reason: 'agent-status', departmentIds: ['sales', 'support'] }],
			]);
			assert.deepEqual(findByAgentId.mock.calls.map(({ arguments: [id] }) => id), ['first']);
		}
	});

	it('falls back to a global invalidation when memberships are empty or unavailable', async () => {
		const { setUserStatusLivechat } = await import('./utils');
		modifiedCount = 1;
		triggerEvent.mock.resetCalls();
		memberships.mock.mockImplementationOnce(async () => []);
		await setUserStatusLivechat('first', ILivechatAgentStatus.AVAILABLE);
		memberships.mock.mockImplementationOnce(async () => {
			throw new Error('lookup failed');
		});
		await setUserStatusLivechat('second', ILivechatAgentStatus.AVAILABLE);
		await new Promise<void>((resolve) => setImmediate(resolve));
		assert.deepEqual(triggerEvent.mock.calls.map(({ arguments: args }) => args), [
			[event, { reason: 'agent-status' }],
			[event, { reason: 'agent-status' }],
		]);
	});

	it('skips membership queries without listeners', async () => {
		const { setUserStatusLivechat } = await import('./utils');
		modifiedCount = 1;
		triggerEvent.mock.resetCalls();
		findByAgentId.mock.resetCalls();
		getListeners.mock.mockImplementationOnce(() => []);
		await setUserStatusLivechat('first', ILivechatAgentStatus.AVAILABLE);
		await new Promise<void>((resolve) => setImmediate(resolve));
		assert.equal(findByAgentId.mock.callCount(), 0);
		assert.equal(triggerEvent.mock.callCount(), 0);
	});

	it('invalidates once per modified batch on opening and closing', async () => {
		const { makeOnlineAgentsAvailable, makeAgentsUnavailableBasedOnBusinessHour } = await import('./business-hour/Helper');
		for (const change of [makeOnlineAgentsAvailable, makeAgentsUnavailableBasedOnBusinessHour]) {
			triggerEvent.mock.resetCalls();
			findByAgentId.mock.resetCalls();
			modifiedCount = 0;
			await change();
			assert.equal(triggerEvent.mock.callCount(), 0);
			assert.equal(findByAgentId.mock.callCount(), 0);
			modifiedCount = 2;
			await change(['first', 'second']);
			assert.equal(findByAgentId.mock.callCount(), 0);
			assert.deepEqual(triggerEvent.mock.calls.map(({ arguments: args }) => args), [[event, { reason: 'business-hours' }]]);
		}
	});
});
