// Starts the development database as a single-member replica set, which the server needs for transactions and change
// streams.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { MongoClient } from 'mongodb';
import { MongoBinary } from 'mongodb-memory-server-core';

const MONGOD_VERSION = '8.0.29';
const REPLICA_SET = 'meteor';

const connect = async (url) => {
	for (let attempt = 0; ; attempt++) {
		try {
			return await MongoClient.connect(url, { directConnection: true, serverSelectionTimeoutMS: 1000 });
		} catch (err) {
			if (attempt === 30) throw err;
			await sleep(500);
		}
	}
};

const initiateReplicaSet = async (admin, host) => {
	try {
		const { config } = await admin.command({ replSetGetConfig: 1 });
		if (config.members[0].host !== host) {
			config.members = [{ _id: 0, host }];
			config.version += 1;
			await admin.command({ replSetReconfig: config, force: true });
		}
	} catch (err) {
		if (err.codeName !== 'NotYetInitialized') throw err;
		await admin.command({ replSetInitiate: { _id: REPLICA_SET, members: [{ _id: 0, host }] } });
	}
	while (!(await admin.command({ hello: 1 })).isWritablePrimary) {
		await sleep(200);
	}
};

/**
 * Starts mongod on `port` with its data in `.local/db`, or in the database a Meteor checkout left in `.meteor/local/db`, and
 * resolves once it accepts writes. `onSpawn` gets the process as soon as it starts, so it can be stopped while it starts up.
 */
export const startDevMongo = async ({ appRoot, port, spawnOptions, onSpawn }) => {
	const meteorDbPath = join(appRoot, '.meteor/local/db');
	const dbPath = !existsSync(join(appRoot, '.local/db')) && existsSync(meteorDbPath) ? meteorDbPath : join(appRoot, '.local/db');
	mkdirSync(dbPath, { recursive: true });

	const mongod = spawn(
		await MongoBinary.getPath({ version: MONGOD_VERSION }),
		['--bind_ip', '127.0.0.1', '--port', String(port), '--dbpath', dbPath, '--oplogSize', '8', '--replSet', REPLICA_SET, '--noauth'],
		{ ...spawnOptions, stdio: ['ignore', 'ignore', 'inherit'] },
	);
	onSpawn?.(mongod);

	const host = `127.0.0.1:${port}`;
	try {
		const client = await connect(`mongodb://${host}`);
		try {
			const admin = client.db('admin');
			const { parsed } = await admin.command({ getCmdLineOpts: 1 });
			if (parsed.storage?.dbPath !== dbPath) {
				throw new Error(`Port ${port} is taken by another mongod (${parsed.storage?.dbPath}); set SERVER_PORT or MONGO_URL.`);
			}
			await initiateReplicaSet(admin, host);
		} finally {
			await client.close();
		}
	} catch (err) {
		mongod.kill();
		throw err;
	}

	return { mongod, url: `mongodb://${host}/meteor` };
};
