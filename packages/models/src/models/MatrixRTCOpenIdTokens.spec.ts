// `BaseRaw` participates in a circular import that leaves it uninitialized when this module is loaded
// directly by jest. Only its constructor matters here, so it is stubbed out.
jest.mock('./BaseRaw.js', () => ({
	BaseRaw: class {
		constructor(
			public db: unknown,
			public name?: string,
		) {}
	},
}));

// oxlint-disable-next-line import-x/first -- must be registered before the module under test is loaded
import { MatrixRTCOpenIdTokensRaw } from './MatrixRTCOpenIdTokens.js';

const setupModel = () => {
	const model = new MatrixRTCOpenIdTokensRaw({ collection: () => ({}) } as never);
	const findOne = jest.fn().mockResolvedValue(null);
	const insertOne = jest.fn().mockResolvedValue({ insertedId: 'hash' });
	Object.defineProperty(model, 'findOne', { value: findOne });
	Object.defineProperty(model, 'insertOne', { value: insertOne });

	return { model, findOne, insertOne };
};

describe('MatrixRTCOpenIdTokensRaw', () => {
	it('should let the database drop a token once it expires', () => {
		const { model } = setupModel();

		expect((model as unknown as { modelIndexes(): unknown }).modelIndexes()).toEqual([{ key: { expiresAt: 1 }, expireAfterSeconds: 0 }]);
	});

	it('should keep the token as given', async () => {
		const { model, insertOne } = setupModel();
		const token = { _id: 'hash', sub: '@alice:rc1', expiresAt: new Date('2026-08-01T13:00:00Z') };

		await model.insertToken(token);

		expect(insertOne).toHaveBeenCalledWith(token);
	});

	// The database drops expired tokens only about once a minute.
	it('should not find a token past its expiry that the database has yet to drop', async () => {
		const { model, findOne } = setupModel();
		const now = new Date('2026-08-01T12:00:00Z');

		await model.findOneUnexpiredById('hash', now);

		expect(findOne).toHaveBeenCalledWith({ _id: 'hash', expiresAt: { $gt: now } });
	});
});
