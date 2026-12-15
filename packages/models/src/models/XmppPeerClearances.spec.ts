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
import { XmppPeerClearancesRaw } from './XmppPeerClearances';

describe('XmppPeerClearancesRaw.findPaginatedByDomainText', () => {
	const setUp = () => {
		const findPaginated = jest.fn().mockReturnValue('page');
		const model = new XmppPeerClearancesRaw({ collection: () => ({}) } as never);
		Object.defineProperty(model, 'findPaginated', { value: findPaginated });
		return { model, findPaginated };
	};

	it('selects every clearance when there is no text', () => {
		const { model, findPaginated } = setUp();
		const options = { sort: { _id: 1 as const }, skip: 0, limit: 25 };

		expect(model.findPaginatedByDomainText(undefined, options)).toBe('page');

		expect(findPaginated).toHaveBeenCalledWith({}, options);
	});

	it('selects the domains containing the text, ignoring case and reading it literally', () => {
		const { model, findPaginated } = setUp();

		model.findPaginatedByDomainText('Peer.example');

		expect(findPaginated).toHaveBeenCalledWith({ _id: { $regex: 'Peer\\.example', $options: 'i' } }, undefined);
	});
});
