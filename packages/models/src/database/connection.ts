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

let connection: Promise<{ db: Db; client: MongoClient }> | undefined;

export function getConnection(options?: MongoClientOptions): Promise<{ db: Db; client: MongoClient }> {
	connection ??= connectDb(options).then((client) => {
		const db = client.db(name);
		setDatabase({ db, client });
		return { db, client };
	});
	return connection;
}
