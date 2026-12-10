import { afterEach, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import { RateLimiter } from './RateLimiter';

type Call = { type: string; name: string; userId: string | null | undefined; connectionId: string };

const call = (overrides: Partial<Call> = {}): Call => ({
	type: 'method',
	name: 'sendMessage',
	userId: 'user-1',
	connectionId: 'conn-1',
	...overrides,
});

const consumeTimes = (limiter: RateLimiter<Call>, times: number, input: Call) =>
	Array.from({ length: times }, () => limiter.consume(input)).at(-1);

describe('RateLimiter', () => {
	beforeEach(() => {
		mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
	});

	afterEach(() => {
		mock.timers.reset();
	});

	it('should allow a call while no rule matches it', () => {
		const limiter = new RateLimiter<Call>();
		limiter.addRule({ match: { name: 'login' }, numRequestsAllowed: 1, intervalTime: 1000 });

		expect(consumeTimes(limiter, 5, call())).to.deep.equal({ allowed: true, timeToReset: 0, numInvocationsLeft: Infinity });
	});

	it('should match a field by value or by predicate, and every field of the rule', () => {
		const limiter = new RateLimiter<Call>();
		limiter.addRule({ match: { type: 'method', name: (name) => name.startsWith('stream-') }, numRequestsAllowed: 1, intervalTime: 1000 });

		expect(consumeTimes(limiter, 2, call({ name: 'stream-room-messages' }))?.allowed).to.be.false;
		expect(consumeTimes(limiter, 2, call({ type: 'subscription', name: 'stream-notify-user' }))?.allowed).to.be.true;
		expect(consumeTimes(limiter, 2, call({ name: 'sendMessage' }))?.allowed).to.be.true;
	});

	it('should count calls separately per value of the fields the rule names, and ignore the others', () => {
		const limiter = new RateLimiter<Call>();
		limiter.addRule({ match: { userId: () => true }, numRequestsAllowed: 2, intervalTime: 1000 });

		limiter.consume(call({ connectionId: 'conn-1' }));
		limiter.consume(call({ connectionId: 'conn-2' }));
		expect(limiter.consume(call({ connectionId: 'conn-3' })).allowed).to.be.false;
		expect(limiter.consume(call({ userId: 'user-2' })).allowed).to.be.true;
	});

	it('should tell apart calls whose field values only run together the same', () => {
		const limiter = new RateLimiter<Call>();
		limiter.addRule({ match: { userId: () => true, connectionId: () => true }, numRequestsAllowed: 1, intervalTime: 1000 });

		expect(limiter.consume(call({ userId: 'ab', connectionId: 'c' })).allowed).to.be.true;
		expect(limiter.consume(call({ userId: 'a', connectionId: 'bc' })).allowed).to.be.true;
	});

	it('should count a null and an undefined value apart', () => {
		const limiter = new RateLimiter<Call>();
		limiter.addRule({ match: { userId: () => true }, numRequestsAllowed: 1, intervalTime: 1000 });

		expect(limiter.consume(call({ userId: null })).allowed).to.be.true;
		expect(limiter.consume(call({ userId: undefined })).allowed).to.be.true;
		expect(limiter.consume(call({ userId: null })).allowed).to.be.false;
	});

	it('should let the calls up to the limit through and report the calls left and the time to the end of the window', () => {
		const limiter = new RateLimiter<Call>();
		limiter.addRule({ match: { userId: () => true }, numRequestsAllowed: 3, intervalTime: 10_000 });
		mock.timers.tick(4000);

		expect(limiter.consume(call())).to.deep.equal({ allowed: true, timeToReset: 6000, numInvocationsLeft: 2 });
		expect(limiter.consume(call())).to.deep.equal({ allowed: true, timeToReset: 6000, numInvocationsLeft: 1 });
		expect(limiter.consume(call())).to.deep.equal({ allowed: true, timeToReset: 6000, numInvocationsLeft: 0 });
		expect(limiter.consume(call())).to.deep.equal({ allowed: false, timeToReset: 6000, numInvocationsLeft: 0 });
	});

	it('should share one window among all the counters of a rule, starting when the rule is added', () => {
		const limiter = new RateLimiter<Call>();
		limiter.addRule({ match: { userId: () => true }, numRequestsAllowed: 1, intervalTime: 10_000 });

		mock.timers.tick(7000);
		limiter.consume(call({ userId: 'early' }));
		expect(limiter.consume(call({ userId: 'early' }))).to.include({ allowed: false, timeToReset: 3000 });

		mock.timers.tick(2000);
		expect(limiter.consume(call({ userId: 'late' }))).to.include({ allowed: true, timeToReset: 1000 });
	});

	it('should reset every counter of a rule once a call comes after its window, and start the next window with that call', () => {
		const limiter = new RateLimiter<Call>();
		limiter.addRule({ match: { userId: () => true }, numRequestsAllowed: 1, intervalTime: 10_000 });
		limiter.consume(call({ userId: 'a' }));
		limiter.consume(call({ userId: 'b' }));

		mock.timers.tick(10_000);
		expect(limiter.consume(call({ userId: 'a' })).allowed, 'still inside the window at its last millisecond').to.be.false;

		mock.timers.tick(5000);
		expect(limiter.consume(call({ userId: 'a' }))).to.include({ allowed: true, timeToReset: 10_000 });
		expect(limiter.consume(call({ userId: 'b' }))).to.include({ allowed: true, timeToReset: 10_000 });
	});

	it('should refuse a call over any rule, with the longest wait among the rules over their limit', () => {
		const limiter = new RateLimiter<Call>();
		limiter.addRule({ match: { userId: () => true }, numRequestsAllowed: 1, intervalTime: 20_000 });
		limiter.addRule({ match: { connectionId: () => true }, numRequestsAllowed: 1, intervalTime: 5000 });
		limiter.addRule({ match: { name: () => true }, numRequestsAllowed: 100, intervalTime: 60_000 });

		limiter.consume(call());
		expect(limiter.consume(call())).to.deep.equal({ allowed: false, timeToReset: 20_000, numInvocationsLeft: 0 });
	});

	it('should report, while allowed, the rule with the fewest calls left', () => {
		const limiter = new RateLimiter<Call>();
		limiter.addRule({ match: { userId: () => true }, numRequestsAllowed: 100, intervalTime: 60_000 });
		limiter.addRule({ match: { connectionId: () => true }, numRequestsAllowed: 5, intervalTime: 10_000 });

		expect(limiter.consume(call())).to.deep.equal({ allowed: true, timeToReset: 10_000, numInvocationsLeft: 4 });
	});

	// clients read this wait in the error, so the order the rules were added in is part of what they see
	it('should keep the wait of an allowed rule seen before the refusing one when it is longer', () => {
		const limiter = new RateLimiter<Call>();
		limiter.addRule({ match: { userId: () => true }, numRequestsAllowed: 100, intervalTime: 60_000 });
		limiter.addRule({ match: { connectionId: () => true }, numRequestsAllowed: 1, intervalTime: 3000 });

		limiter.consume(call());
		expect(limiter.consume(call())).to.deep.equal({ allowed: false, timeToReset: 60_000, numInvocationsLeft: 0 });

		const reversed = new RateLimiter<Call>();
		reversed.addRule({ match: { connectionId: () => true }, numRequestsAllowed: 1, intervalTime: 3000 });
		reversed.addRule({ match: { userId: () => true }, numRequestsAllowed: 100, intervalTime: 60_000 });

		reversed.consume(call());
		expect(reversed.consume(call())).to.deep.equal({ allowed: false, timeToReset: 3000, numInvocationsLeft: 0 });
	});

	it('should tell each rule over its limit, and only those, by how much', () => {
		const limiter = new RateLimiter<Call>();
		const overUser = sinon.spy();
		const underConnection = sinon.spy();
		limiter.addRule({ match: { userId: () => true }, numRequestsAllowed: 1, intervalTime: 5000, onExceeded: overUser });
		limiter.addRule({ match: { connectionId: () => true }, numRequestsAllowed: 10, intervalTime: 5000, onExceeded: underConnection });

		limiter.consume(call());
		limiter.consume(call());
		const input = call();
		limiter.consume(input);

		expect(underConnection.called).to.be.false;
		expect(overUser.callCount).to.equal(2);
		expect(overUser.lastCall.args).to.deep.equal([
			{ allowed: false, timeToReset: 5000, numInvocationsLeft: 0, numInvocationsExceeded: 2 },
			input,
		]);
	});

	it('should stop counting against a removed rule', () => {
		const limiter = new RateLimiter<Call>();
		const ruleId = limiter.addRule({ match: { userId: () => true }, numRequestsAllowed: 1, intervalTime: 5000 });
		limiter.consume(call());

		limiter.removeRule(ruleId);

		expect(limiter.consume(call()).allowed).to.be.true;
	});

	it('should refuse the call and go on with the other rules when the hook of one throws', () => {
		const limiter = new RateLimiter<Call>();
		const laterHook = sinon.spy();
		const consoleError = sinon.stub(console, 'error');
		limiter.addRule({
			match: { userId: () => true },
			numRequestsAllowed: 1,
			intervalTime: 5000,
			onExceeded: () => {
				throw new Error('hook failed');
			},
		});
		limiter.addRule({ match: { connectionId: () => true }, numRequestsAllowed: 1, intervalTime: 20_000, onExceeded: laterHook });

		try {
			limiter.consume(call());
			expect(limiter.consume(call())).to.deep.equal({ allowed: false, timeToReset: 20_000, numInvocationsLeft: 0 });
			expect(laterHook.calledOnce).to.be.true;
			expect(consoleError.calledOnce).to.be.true;
		} finally {
			consoleError.restore();
		}
	});

	// a method name that is not a string makes a name matcher throw; the call must not use up the other rules' budget
	it('should count nothing when a matcher throws, even against the rules added before it', () => {
		const limiter = new RateLimiter<Call>();
		limiter.addRule({ match: { connectionId: () => true }, numRequestsAllowed: 1, intervalTime: 60_000 });
		limiter.addRule({ match: { name: (name) => !name.startsWith('stream-') }, numRequestsAllowed: 100, intervalTime: 60_000 });
		const badName = call({ name: 5 as unknown as string });

		expect(() => limiter.consume(badName)).to.throw(TypeError);
		expect(() => limiter.consume(badName)).to.throw(TypeError);
		expect(limiter.consume(call()).allowed).to.be.true;
	});
});
