import { checkSession } from '../__vectors__/checkSession.js';
import { checkVectors } from '../__vectors__/checkVectors.js';
import * as e2ee from '../src/e2ee/index.js';

describe('E2EE compatibility vectors', () => {
	afterEach(() => {
		e2ee.setCrypto(undefined);
	});

	it('should read and write every known format with the global crypto', async () => {
		const results = await checkVectors(e2ee, crypto);

		expect(results.filter(({ error }) => error)).toEqual([]);
	});

	it('should never fall back to the global crypto when one is injected', async () => {
		e2ee.setCrypto({} as e2ee.CryptoProvider);

		const results = await checkVectors(e2ee, crypto);

		expect(results.filter(({ error }) => !error).map(({ name }) => name)).toEqual(['backup refuses a wrong passphrase']);
	});
});

describe('E2EE session scenario', () => {
	it('should let the devices of two accounts share a room', async () => {
		const pumpKeyDistribution = setInterval(() => jest.advanceTimersByTime(10_000), 10);
		// Only the session's interval, which hands out the room keys every 10 seconds.
		jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'nextTick', 'queueMicrotask', 'Date', 'performance'] });

		const results = await checkSession(e2ee);

		jest.useRealTimers();
		clearInterval(pumpKeyDistribution);
		expect(results.filter(({ error }) => error)).toEqual([]);
	});
});
