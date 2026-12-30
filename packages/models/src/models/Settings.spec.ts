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
import { SettingsRaw } from './Settings';

describe('SettingsRaw.findNotHiddenPublicUpdatedAfter', () => {
	it('finds licensed settings whenever they were updated, since a license change does not update them', () => {
		const find = jest.fn();
		const model = new SettingsRaw({ collection: () => ({}) } as never);
		Object.defineProperty(model, 'find', { value: find });
		const updatedAt = new Date();

		model.findNotHiddenPublicUpdatedAfter(updatedAt);

		expect(find.mock.calls[0][0]).toEqual({
			hidden: { $ne: true },
			public: true,
			$or: [{ _updatedAt: { $gt: updatedAt } }, { enterprise: true }],
		});
	});
});
