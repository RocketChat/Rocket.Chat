import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';
import _ from 'underscore';

import type { DdpCall } from '../lib/rateLimiting/ddpRateLimiter';

const settingValues = new Map<string, unknown>();
const watchers: [RegExp, () => void][] = [];
const ddpRateLimitExceeded = { inc: sinon.spy() };
const ddpRateLimitExceededTotal = { inc: sinon.spy() };
const loggerInfo = sinon.spy();
const loggerNames: string[] = [];

const limits = ['IP', 'User', 'Connection', 'User_By_Method', 'Connection_By_Method'] as const;

let ddpRateLimiter: typeof import('../lib/rateLimiting/ddpRateLimiter').ddpRateLimiter;
let limitMethodPerUser: typeof import('../lib/rateLimiting/ddpRateLimiter').limitMethodPerUser;

const call = (overrides: Partial<DdpCall> = {}): DdpCall => ({
	type: 'method',
	name: 'sendMessage',
	userId: 'user-id',
	connectionId: 'conn-1',
	clientAddress: '203.0.113.7',
	...overrides,
});

const consumeTimes = (times: number, input: DdpCall) => Array.from({ length: times }, () => ddpRateLimiter.consume(input)).at(-1);

const configure = (
	limit: (typeof limits)[number],
	values: { enabled: boolean; allowed?: number; interval?: number },
	registeredWatchers = watchers,
) => {
	settingValues.set(`DDP_Rate_Limit_${limit}_Enabled`, values.enabled);
	settingValues.set(`DDP_Rate_Limit_${limit}_Requests_Allowed`, values.allowed);
	settingValues.set(`DDP_Rate_Limit_${limit}_Interval_Time`, values.interval);
	const setting = `DDP_Rate_Limit_${limit}_Enabled`;
	registeredWatchers.filter(([regex]) => regex.test(setting)).forEach(([, callback]) => callback());
};

// loads another copy of the module under the given environment, and hands back the watchers it registered
const loadAnotherCopy = (env: Record<string, string | undefined>) => {
	const saved = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
	const setEnv = (values: Record<string, string | undefined>) =>
		Object.entries(values).forEach(([key, value]) => {
			if (value === undefined) {
				delete process.env[key];
			} else {
				process.env[key] = value;
			}
		});
	const registeredBefore = watchers.length;
	setEnv(env);
	try {
		delete require.cache[require.resolve('./rateLimiter')];
		// oxlint-disable-next-line @typescript-eslint/no-require-imports -- import() returns the copy it loaded first, require reloads it
		require('./rateLimiter');
	} finally {
		setEnv(saved);
	}
	return watchers.splice(registeredBefore);
};

describe('DDP rate limits from the settings', () => {
	before(async () => {
		mock.module('underscore', { exports: { default: { each: _.each, debounce: (fn: unknown) => fn } } });
		mock.module('../lib/metrics', { exports: { metrics: { ddpRateLimitExceeded, ddpRateLimitExceededTotal } } });
		mock.module('@rocket.chat/logger', {
			exports: {
				Logger: class {
					info = loggerInfo;

					constructor(name: string) {
						loggerNames.push(name);
					}
				},
			},
		});
		mock.module('../settings', {
			exports: {
				settings: {
					get: (key: string) => settingValues.get(key),
					watchByRegex: (regex: RegExp, callback: () => void) => watchers.push([regex, callback]),
				},
			},
		});
		({ ddpRateLimiter, limitMethodPerUser } = await import('../lib/rateLimiting/ddpRateLimiter'));
		await import('./rateLimiter');
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		limits.forEach((limit) => configure(limit, { enabled: false }));
		mock.timers.reset();
		mock.timers.enable({ apis: ['Date'], now: Date.now() });
		ddpRateLimitExceeded.inc.resetHistory();
		ddpRateLimitExceededTotal.inc.resetHistory();
		loggerInfo.resetHistory();
	});

	it('should limit each address to the configured calls per interval, except the server itself', () => {
		configure('IP', { enabled: true, allowed: 2, interval: 60000 });

		expect(consumeTimes(3, call({ connectionId: 'a' }))).to.include({ allowed: false, timeToReset: 60000 });
		expect(consumeTimes(1, call({ clientAddress: '198.51.100.1' }))?.allowed).to.be.true;
		expect(consumeTimes(5, call({ clientAddress: '127.0.0.1' }))?.allowed).to.be.true;
	});

	it('should limit each connection, logged in or not', () => {
		configure('Connection', { enabled: true, allowed: 2, interval: 60000 });

		ddpRateLimiter.consume(call({ userId: 'one' }));
		ddpRateLimiter.consume(call({ userId: null }));
		expect(ddpRateLimiter.consume(call({ userId: 'two' })).allowed).to.be.false;
		expect(ddpRateLimiter.consume(call({ connectionId: 'conn-2' })).allowed).to.be.true;
	});

	it('should limit only logged-in users by user', () => {
		configure('User', { enabled: true, allowed: 2, interval: 60000 });

		expect(consumeTimes(3, call({ connectionId: 'other' }))?.allowed).to.be.false;
		expect(consumeTimes(5, call({ userId: null }))?.allowed).to.be.true;
		expect(consumeTimes(5, call({ userId: undefined }))?.allowed).to.be.true;
	});

	it('should count each method apart and give stream subscriptions four times the calls and the interval', () => {
		configure('User_By_Method', { enabled: true, allowed: 2, interval: 10000 });

		expect(consumeTimes(3, call())).to.include({ allowed: false, timeToReset: 10000 });
		expect(consumeTimes(2, call({ name: 'loadHistory' }))?.allowed).to.be.true;
		expect(consumeTimes(8, call({ type: 'subscription', name: 'stream-room-messages' }))?.allowed).to.be.true;
		expect(consumeTimes(1, call({ type: 'subscription', name: 'stream-room-messages' }))).to.include({
			allowed: false,
			timeToReset: 40000,
		});
		// past the stream rule's 8 calls: a method must not count against it, or the wait would be 40 s
		expect(consumeTimes(7, call())).to.include({ allowed: false, timeToReset: 10000 });
	});

	it('should give stream subscriptions on a connection four times the per-method calls and interval', () => {
		configure('Connection_By_Method', { enabled: true, allowed: 2, interval: 10000 });

		expect(consumeTimes(3, call())).to.include({ allowed: false, timeToReset: 10000 });
		expect(consumeTimes(8, call({ type: 'subscription', name: 'stream-notify-user' }))?.allowed).to.be.true;
		expect(consumeTimes(1, call({ type: 'subscription', name: 'stream-notify-user' }))).to.include({
			allowed: false,
			timeToReset: 40000,
		});
		expect(consumeTimes(7, call())).to.include({ allowed: false, timeToReset: 10000 });
	});

	it('should leave a method with a limit of its own out of the per-method limits, but not the account methods', () => {
		limitMethodPerUser('methodWithOwnLimit', 1000, 1000);
		configure('Connection_By_Method', { enabled: true, allowed: 2, interval: 10000 });

		expect(consumeTimes(5, call({ name: 'methodWithOwnLimit' }))?.allowed).to.be.true;
		expect(consumeTimes(3, call({ name: 'login' }))?.allowed).to.be.false;
	});

	it('should drop the limit when it is turned off and apply new values, in a new window, when it is changed', () => {
		configure('IP', { enabled: true, allowed: 1, interval: 60000 });
		expect(consumeTimes(2, call())?.allowed).to.be.false;

		configure('IP', { enabled: false });
		expect(consumeTimes(5, call())?.allowed).to.be.true;

		configure('IP', { enabled: true, allowed: 3, interval: 1000 });
		expect(consumeTimes(3, call())).to.deep.equal({ allowed: true, timeToReset: 1000, numInvocationsLeft: 0 });
		expect(consumeTimes(1, call())?.allowed).to.be.false;
	});

	it('should allow 10 calls per second when a limit or an interval is set to 0', () => {
		configure('IP', { enabled: true, allowed: 0, interval: 0 });

		expect(consumeTimes(10, call())).to.include({ allowed: true, timeToReset: 1000 });
		expect(consumeTimes(1, call())?.allowed).to.be.false;
	});

	it('should count each refused call in the metrics, labelled with the limit and the call', () => {
		configure('Connection', { enabled: true, allowed: 1, interval: 60000 });

		consumeTimes(2, call({ userId: null }));

		const labels = {
			limit_name: 'Connection',
			user_id: 'null',
			client_address: '203.0.113.7',
			type: 'method',
			name: 'sendMessage',
			connection_id: 'conn-1',
		};
		expect(ddpRateLimitExceeded.inc.calledOnceWith(labels)).to.be.true;
		expect(ddpRateLimitExceededTotal.inc.calledOnceWith(labels)).to.be.true;
	});

	it('should log each refusal with the limit that refused it', () => {
		const messages = {
			IP: 'limit by address',
			User: 'limit by userId',
			Connection: 'limit by connectionId',
			User_By_Method: 'limit by userId per method',
			Connection_By_Method: 'limit by connectionId per method',
		};
		limits.forEach((limit, i) => {
			configure(limit, { enabled: true, allowed: 1, interval: 10000 });
			const input = call({ clientAddress: `198.51.100.${i}`, userId: `user-${i}`, connectionId: `conn-${i}` });

			consumeTimes(2, input);

			expect(loggerInfo.lastCall.args, limit).to.deep.equal([
				{
					msg: messages[limit],
					reply: { allowed: false, timeToReset: 10000, numInvocationsLeft: 0, numInvocationsExceeded: 1 },
					input,
				},
			]);
			configure(limit, { enabled: false });
		});
		expect(loggerNames).to.include('RateLimiter');
	});

	it('should write refusals to the console instead of the logger when RATE_LIMITER_LOGGER is console', () => {
		const consoleWatchers = loadAnotherCopy({ RATE_LIMITER_LOGGER: 'console' });
		const warn = sinon.stub(console, 'warn');
		try {
			configure('Connection', { enabled: true, allowed: 1, interval: 60000 }, consoleWatchers);
			const input = call();

			consumeTimes(2, input);

			expect(warn.firstCall.args).to.deep.equal(['DDP RATE LIMIT:', 'limit by connectionId']);
			expect(JSON.parse(warn.secondCall.args[0])).to.deep.equal({
				reply: { allowed: false, timeToReset: 60000, numInvocationsLeft: 0, numInvocationsExceeded: 1 },
				input,
			});
			expect(loggerInfo.called).to.be.false;
		} finally {
			warn.restore();
			configure('Connection', { enabled: false }, consoleWatchers);
		}
	});

	it('should not limit anything from the settings while TEST_MODE is set', () => {
		expect(loadAnotherCopy({ TEST_MODE: 'true' })).to.be.empty;
		expect(loadAnotherCopy({ TEST_MODE: undefined })).to.have.lengthOf(limits.length);
	});
});
