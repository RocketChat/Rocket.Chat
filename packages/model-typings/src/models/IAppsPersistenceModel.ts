import type { DeleteResult, Filter, UpdateOptions, UpdateResult } from 'mongodb';

import type { IBaseModel } from './IBaseModel';

// TODO: type for appspersistence
export interface IAppsPersistenceModel extends IBaseModel<any> {
	remove(query: Filter<any>): Promise<DeleteResult>;
	/** Updates the record of the app that has exactly the given associations, in any order. A record with the same order takes precedence. */
	updateDataByAppIdAndAssociations(appId: string, associations: object[], data: object, options?: UpdateOptions): Promise<UpdateResult>;
}
