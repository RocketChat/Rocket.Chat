// `BaseRaw` participates in a circular import that leaves it uninitialized when this module is loaded
// directly by jest. Only its constructor matters here, so it is stubbed out.
jest.mock('./BaseRaw', () => ({
	BaseRaw: class {
		constructor(
			public db: unknown,
			public name?: string,
		) {}
	},
}));

// oxlint-disable-next-line import-x/first -- must be registered before the module under test is loaded
import { AppsModel } from './Apps';

describe('AppsModel log storage policy', () => {
	const model = (updateOne: jest.Mock) => {
		const apps = new AppsModel({ collection: () => ({}) } as never);
		Object.defineProperty(apps, 'updateOne', { value: updateOne });
		return apps;
	};

	it("stores the admin's policy on the app with that _id", async () => {
		const updateOne = jest.fn().mockResolvedValue({ modifiedCount: 1 });

		await model(updateOne).setLogStoragePolicyById('app-doc', 'errors');

		expect(updateOne).toHaveBeenCalledWith({ _id: 'app-doc' }, { $set: { logStoragePolicy: 'errors' } });
	});
});
