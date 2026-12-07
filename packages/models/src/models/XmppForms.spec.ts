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
import { XmppFormsRaw } from './XmppForms';

const setUp = () => {
	const model = new XmppFormsRaw({ collection: () => ({}) } as never);
	const stubs = {
		findPaginated: jest.fn().mockReturnValue('page'),
		updateOne: jest.fn().mockReturnValue('updated'),
		findOneAndUpdate: jest.fn().mockReturnValue('form'),
	};
	for (const [name, value] of Object.entries(stubs)) {
		Object.defineProperty(model, name, { value });
	}
	return { model, ...stubs };
};

describe('XmppFormsRaw (fmn-spiral-6 pubsub-forms)', () => {
	it('R13: finds the forms whose title or slug contains the text, read literally', () => {
		const { model, findPaginated } = setUp();

		model.findPaginatedByText('sit.rep');
		model.findPaginatedByText(undefined);

		const pattern = { $regex: 'sit\\.rep', $options: 'i' };
		expect(findPaginated).toHaveBeenNthCalledWith(1, { $or: [{ title: pattern }, { slug: pattern }] }, undefined);
		expect(findPaginated).toHaveBeenNthCalledWith(2, {}, undefined);
	});

	it('R11: an edit sets the new definition under the next template item id, dropping a cleared description', () => {
		const { model, findOneAndUpdate } = setUp();
		const definition = { title: 'SITREP', rid: 'r1', fields: [] };

		void model.updateDefinitionById('f1', definition, { _id: 'u1' });

		expect(findOneAndUpdate).toHaveBeenCalledWith(
			{ _id: 'f1' },
			{ $set: { ...definition, updatedBy: { _id: 'u1' } }, $unset: { description: 1 }, $inc: { version: 1 } },
			{ returnDocument: 'after' },
		);
	});

	it('R4: adds a subscription only for a JID without one and while the form holds fewer than the most allowed', () => {
		const { model, updateOne } = setUp();
		const subscription = { jid: 'ada@remote.tld/phone', bareJid: 'ada@remote.tld', subid: 's1', ts: new Date(0) };

		void model.addSubscriptionById('f1', subscription, 500);

		expect(updateOne).toHaveBeenCalledWith(
			{ '_id': 'f1', 'subscriptions.jid': { $ne: 'ada@remote.tld/phone' }, 'subscriptions.499': { $exists: false } },
			{ $push: { subscriptions: subscription } },
		);
	});
});
