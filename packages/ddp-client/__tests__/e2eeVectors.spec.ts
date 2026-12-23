import { checkVectors } from '../__vectors__/checkVectors';
import * as e2ee from '../src/e2ee';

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
