import type { Db } from 'mongodb';

import { registerServiceModels, Subscriptions, SubscriptionsRaw, TrashRaw } from './index.js';
import { mockDatabase } from './testing/index.js';

it('applies the same trash projection to subscriptions on the main server and in services', async () => {
	const findOne = jest.fn().mockResolvedValue(null);
	const createIndexes = jest.fn().mockResolvedValue([]);
	const db = {
		collection: (name: string) => (name === 'rocketchat__trash' ? { findOne, createIndexes } : { createIndexes }),
	} as unknown as Db;

	const mainServer = new SubscriptionsRaw(db, new TrashRaw(db));
	mockDatabase({ db });
	registerServiceModels();

	for (const model of [mainServer, Subscriptions]) {
		findOne.mockClear();
		await model.trashFindOneById('sub', { projection: { rid: 1, _id: 0 } });
		expect(findOne).toHaveBeenCalledWith({ _id: 'sub', __collection__: 'subscription' }, { projection: { rid: 1 } });
	}
});
