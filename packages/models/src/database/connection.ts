import { isTracingEnabled } from '@rocket.chat/tracing';
import { MongoClient } from 'mongodb';
import type { Db, MongoClientOptions } from 'mongodb';

import { setDatabase } from './database';

const { MONGO_URL = 'mongodb://localhost:27017/rocketchat' } = process.env;

const name = /^mongodb:\/\/.*?(?::[0-9]+)?\/([^?]*)/.exec(MONGO_URL)?.[1];

function connectDb(options?: MongoClientOptions): Promise<MongoClient> {
	const client = new MongoClient(MONGO_URL, {
		...options,
		monitorCommands: isTracingEnabled(),
	});

	return client.connect().catch((error) => {
		// exits the process in case of any error
		console.error(error);
		process.exit(1);
	});
}

let db: Db;

export const getConnection = ((): ((options?: MongoClientOptions) => Promise<{ db: Db; client: MongoClient }>) => {
	let client: MongoClient;

	return async (options): Promise<{ db: Db; client: MongoClient }> => {
		if (db) {
			return { db, client };
		}
		if (client == null) {
			client = await connectDb(options);
			db = client.db(name);
			setDatabase({ db, client });
		}

		// if getConnection was called multiple times before it was connected, wait for the connection
		return { client, db: client.db(name) };
	};
})();
