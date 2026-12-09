import { isTracingEnabled } from '@rocket.chat/tracing';
import { MongoClient } from 'mongodb';
import type { Db, MongoClientOptions } from 'mongodb';

import { setDatabase } from './database';

const { MONGO_URL = 'mongodb://localhost:27017/rocketchat' } = process.env;

const name = /^mongodb:\/\/.*?(?::[0-9]+)?\/([^?]*)/.exec(MONGO_URL)?.[1];

type Connection = { db: Db; client: MongoClient };

let connection: Connection | undefined;
let connected: Promise<Connection> | undefined;

export function openConnection(options?: MongoClientOptions): Connection {
	if (!connection) {
		const client = new MongoClient(MONGO_URL, { ...options, monitorCommands: isTracingEnabled() });
		connection = { client, db: client.db(name) };
		setDatabase(connection);
	}
	return connection;
}

export function getConnection(options?: MongoClientOptions): Promise<Connection> {
	const opened = openConnection(options);
	connected ??= opened.client.connect().then(
		() => opened,
		(error) => {
			// exits the process in case of any error
			console.error(error);
			process.exit(1);
		},
	);
	return connected;
}
