import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { expect } from 'chai';

import type * as subject from './checkDdpRateLimit';

const login = { type: 'method', name: 'login', userId: null, connectionId: 'conn-1', clientAddress: '203.0.113.7' };

describe('checkDdpRateLimit', () => {
	let checkDdpRateLimit: typeof subject.checkDdpRateLimit;

	before(async () => {
		// mocking gives the suite its own copy of the shared limiter, so the windows its clock moves ahead stay out of later suites
		mock.module('@rocket.chat/core-services', { exports: { ClientSafeError } });
		({ checkDdpRateLimit } = await import('./checkDdpRateLimit'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		mock.timers.enable({ apis: ['Date'], now: Date.now() + 60_000 });
	});

	afterEach(() => {
		mock.timers.reset();
	});

	it('should refuse a call over the limits with too-many-requests and the seconds to wait', () => {
		for (let i = 0; i < 5; i++) {
			checkDdpRateLimit(login);
		}
		mock.timers.tick(1500);

		expect(() => checkDdpRateLimit(login))
			.to.throw()
			.that.deep.includes({
				error: 'too-many-requests',
				reason: 'Error, too many requests. Please slow down. You must wait 9 seconds before trying again.',
				details: { timeToReset: 8500 },
			});
	});
});
