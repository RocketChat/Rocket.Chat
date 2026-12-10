import { afterEach, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';

import type { DdpCall } from './ddpRateLimiter';
import { ddpRateLimiter, hasOwnLimit, limitMethodPerUser } from './ddpRateLimiter';

const call = (overrides: Partial<DdpCall> = {}): DdpCall => ({
	type: 'method',
	name: 'login',
	userId: null,
	connectionId: 'conn-1',
	clientAddress: '203.0.113.7',
	...overrides,
});

const consumeTimes = (times: number, input: DdpCall) => Array.from({ length: times }, () => ddpRateLimiter.consume(input)).at(-1);

// each test starts a minute after the previous one, past every rule's window, so it gets fresh counters
let clock = Date.now();

describe('DDP rate limits', () => {
	beforeEach(() => {
		clock += 60_000;
		mock.timers.enable({ apis: ['Date'], now: clock });
	});

	afterEach(() => {
		mock.timers.reset();
	});

	it('should refuse the sixth login on one connection within 10 seconds', () => {
		expect(consumeTimes(5, call())).to.include({ allowed: true, numInvocationsLeft: 0 });
		expect(consumeTimes(1, call())).to.include({ allowed: false, timeToReset: 10_000 });
	});

	it('should count each account method, and each connection, apart', () => {
		consumeTimes(5, call());

		expect(consumeTimes(5, call({ name: 'createUser' }))?.allowed).to.be.true;
		expect(consumeTimes(5, call({ name: 'resetPassword' }))?.allowed).to.be.true;
		expect(consumeTimes(5, call({ name: 'forgotPassword' }))?.allowed).to.be.true;
		expect(consumeTimes(5, call({ connectionId: 'conn-2' }))?.allowed).to.be.true;
		expect(consumeTimes(6, call({ name: 'forgotPassword', connectionId: 'conn-3' }))?.allowed).to.be.false;
	});

	it('should not limit other methods, or subscriptions named like an account method', () => {
		expect(consumeTimes(20, call({ name: 'logout' }))?.allowed).to.be.true;
		expect(consumeTimes(20, call({ type: 'subscription' }))?.allowed).to.be.true;
	});

	it('should limit each user on a method with a limit of its own, and keep the account methods without one', () => {
		limitMethodPerUser('sendTestEmail', 1, 1000);

		expect(hasOwnLimit('sendTestEmail')).to.be.true;
		expect(hasOwnLimit('login')).to.be.false;
		expect(consumeTimes(1, call({ name: 'sendTestEmail', userId: 'a', connectionId: 'x' }))?.allowed).to.be.true;
		expect(consumeTimes(1, call({ name: 'sendTestEmail', userId: 'a', connectionId: 'y' }))).to.include({
			allowed: false,
			timeToReset: 1000,
		});
		expect(consumeTimes(1, call({ name: 'sendTestEmail', userId: 'b' }))?.allowed).to.be.true;
	});
});
