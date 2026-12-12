import type { AppLogStoragePolicy } from '@rocket.chat/core-typings';
import type { IAppsModel } from '@rocket.chat/model-typings';
import type { Db, UpdateResult } from 'mongodb';

import { BaseRaw } from './BaseRaw';

export class AppsModel extends BaseRaw<any> implements IAppsModel {
	constructor(db: Db) {
		super(db, 'apps');
	}

	setLogStoragePolicyById(_id: string, policy: AppLogStoragePolicy): Promise<UpdateResult> {
		return this.updateOne({ _id }, { $set: { logStoragePolicy: policy } });
	}
}
