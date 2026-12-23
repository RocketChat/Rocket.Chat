import type { IAppsPersistenceModel } from '@rocket.chat/model-typings';
import type { Db, DeleteResult, Filter, IndexDescription, UpdateOptions, UpdateResult } from 'mongodb';

import { BaseRaw } from './BaseRaw';

export class AppsPersistenceModel extends BaseRaw<any> implements IAppsPersistenceModel {
	constructor(db: Db) {
		super(db, 'apps_persistence');
	}

	protected override modelIndexes(): IndexDescription[] {
		return [
			{
				key: {
					appId: 1,
					associations: 1,
				},
			},
		];
	}

	remove(query: Filter<any>): Promise<DeleteResult> {
		// App persistence records are not recoverable after uninstall.
		return this.deleteManyPermanently(query);
	}

	updateDataByAppIdAndAssociations(appId: string, associations: object[], data: object, options?: UpdateOptions): Promise<UpdateResult> {
		const hasAllAndNoOther = {
			// MongoDB rejects upserts that filter by `$all` with more than one plain value
			$all: associations.map((association) => ({ $elemMatch: { $eq: association } })),
			$not: { $elemMatch: { $nin: associations } },
		};

		return this.updateOne(
			// `$all` with an empty array never matches
			{ appId, associations: associations.length ? hasAllAndNoOther : [] },
			{ $set: { data }, $setOnInsert: { associations } },
			options,
		);
	}
}
