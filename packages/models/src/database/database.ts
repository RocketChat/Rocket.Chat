import type { Db, MongoClient, ReadPreferenceLike } from 'mongodb';
import { ReadPreference } from 'mongodb';

export type Database = { db: Db; client: MongoClient };

let database: Database | undefined;

export function setDatabase(connection: Database): void {
	database = connection;
}

function getDatabase(): Database {
	if (!database) {
		throw new Error('The database was used before setDatabase was called');
	}
	return database;
}

export const getDb = (): Db => getDatabase().db;

export const getMongoClient = (): MongoClient => getDatabase().client;

export const readSecondaryPreferred = (): ReadPreferenceLike =>
	new ReadPreference(ReadPreference.SECONDARY_PREFERRED, database?.db.readPreference?.tags);
