import type { IAppsPersistenceModel } from '@rocket.chat/model-typings';
import type { Db, DeleteResult, Filter, IndexDescription } from 'mongodb';

import { BaseRaw } from './BaseRaw.js';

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
}
