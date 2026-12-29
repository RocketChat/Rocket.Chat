import { isTracingEnabled } from '@rocket.chat/tracing';
import { MongoClient } from 'mongodb';
import type { MongoClientOptions } from 'mongodb';

import { type Database, setDatabase } from './database.js';

const { MONGO_URL = 'mongodb://localhost:27017/rocketchat' } = process.env;

const name = /^mongodb:\/\/.*?(?::[0-9]+)?\/([^?]*)/.exec(MONGO_URL)?.[1];

let connection: Database | undefined;
let connected: Promise<Database> | undefined;

export function openConnection(options?: MongoClientOptions): Database {
	if (!connection) {
		const client = new MongoClient(MONGO_URL, { ...options, monitorCommands: isTracingEnabled() });
		connection = { client, db: client.db(name) };
		setDatabase(connection);
	}
	return connection;
}

export function getConnection(): Promise<Database> {
	const opened = openConnection();
	connected ??= opened.client.connect().then(
		() => opened,
		(error) => {
			console.error(error);
			process.exit(1);
		},
	);
	return connected;
}
