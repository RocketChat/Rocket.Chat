import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';

import type * as subject from './checkDdpRateLimit';

const login = { type: 'method', name: 'login', userId: null, connectionId: 'conn-1', clientAddress: '203.0.113.7' };

describe('checkDdpRateLimit', () => {
	const consume = mock.fn(() => ({ allowed: false, timeToReset: 8500, numInvocationsLeft: 0 }));
	let checkDdpRateLimit: typeof subject.checkDdpRateLimit;

	before(async () => {
		mock.module('../rateLimiting/ddpRateLimiter', { exports: { ddpRateLimiter: { consume } } });
		({ checkDdpRateLimit } = await import('./checkDdpRateLimit'));
	});

	after(() => mock.restoreAll());

	it('should refuse a call over the limits with too-many-requests and the seconds to wait', () => {
		expect(() => checkDdpRateLimit(login))
			.to.throw()
			.that.deep.includes({
				error: 'too-many-requests',
				reason: 'Error, too many requests. Please slow down. You must wait 9 seconds before trying again.',
				details: { timeToReset: 8500 },
			});
		expect(consume.mock.calls[0].arguments).to.deep.equal([login]);
	});
});
