import type { AppLogStoragePolicy } from '@rocket.chat/core-typings';
import type { UpdateResult } from 'mongodb';

import type { IBaseModel } from './IBaseModel';

// TODO: type for AppLogs
export interface IAppsModel extends IBaseModel<any> {
	setLogStoragePolicyById(_id: string, policy: AppLogStoragePolicy): Promise<UpdateResult>;
}
