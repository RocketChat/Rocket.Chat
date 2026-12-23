import type { IBaseModel } from '@rocket.chat/model-typings';
import type { Db, MongoClient } from 'mongodb';

import { type Database, setDatabase } from '../database/database.js';
import type * as models from '../index.js';
import { registerModel } from '../proxify.js';

type Models = typeof models;

export type ModelName = { [K in keyof Models]: Models[K] extends IBaseModel<any, any, any> ? K : never }[keyof Models];

export const mockModel = <K extends ModelName>(name: K, double: Partial<Record<keyof Models[K], unknown>>): void =>
	registerModel(`I${name}Model`, double as unknown as IBaseModel<any>);

export const mockDatabase = (double: {
	db?: Partial<Record<keyof Db, unknown>>;
	client?: Partial<Record<keyof MongoClient, unknown>>;
}): void => setDatabase({ db: {}, client: {}, ...double } as unknown as Database);
