import { Accounts } from 'meteor/accounts-base';
import { MongoInternals } from 'meteor/mongo';

import { expireLoginTokens } from '../../lib/auth/expireLoginTokens';

// Meteor's accounts-base still runs the expiry interval and calls this
Accounts._expireTokens = expireLoginTokens;

type Callbacks = {
	added(id: string, record: object): void;
};

// Answers every observe with a single read, so Meteor never polls the database
const { mongo } = MongoInternals.defaultRemoteCollectionDriver();
MongoInternals.Connection.prototype._observeChanges = async function (
	{
		collectionName,
		selector,
		options = {},
	}: {
		collectionName: string;
		selector: Record<string, any>;
		options?: {
			projection?: Record<string, number>;
			fields?: Record<string, number>;
		};
	},
	_ordered: boolean,
	callbacks: Callbacks,
): Promise<any> {
	if (callbacks?.added) {
		const records = await mongo
			.rawCollection(collectionName)
			.find(selector, {
				...(options.projection || options.fields ? { projection: options.projection || options.fields } : {}),
			})
			.toArray();

		for (const { _id, ...fields } of records) {
			callbacks.added(String(_id), fields);
		}
	}

	return {
		stop: (): void => undefined,
	};
};
