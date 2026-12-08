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

export function readSecondaryPreferred(): ReadPreferenceLike {
	const tags = database?.db.readPreference?.tags;
	if (tags?.length) {
		return new ReadPreference(ReadPreference.SECONDARY_PREFERRED, tags);
	}

	// For some reason the new ReadPreference definition requires the tags parameter even not been
	// required by the code implementation and, for some reason, when passing an empty array it
	// doesn't ignore the tags and stop using the secondaries.
	return ReadPreference.SECONDARY_PREFERRED;
}
