import { afterEach, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';

import { checkDdpRateLimit } from './checkDdpRateLimit';

const login = { type: 'method', name: 'login', userId: null, connectionId: 'conn-1', clientAddress: '203.0.113.7' };

describe('checkDdpRateLimit', () => {
	beforeEach(() => {
		mock.timers.enable({ apis: ['Date'], now: Date.now() + 24 * 60 * 60_000 });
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
