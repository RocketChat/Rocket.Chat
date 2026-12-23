import { api } from '@rocket.chat/core-services';
import { Logger } from '@rocket.chat/logger';
import { getConnection, registerServiceModels } from '@rocket.chat/models';
import { startBroker } from '@rocket.chat/network-broker';
import { startTracing } from '@rocket.chat/tracing';

import { loadConfig } from './config';
import type { Config } from './config';
import { createHealthServer } from './health';
import { createMastra, createStorage } from './mastra';
import { WorkflowRuntimeService } from './WorkflowRuntimeService';

const PORT = process.env.PORT || 3041;
const { MONGO_URL = 'mongodb://localhost:27017/rocketchat' } = process.env;

const logger = new Logger('WorkflowRuntime');

void (async () => {
	let config: Config;
	try {
		config = loadConfig(process.env);
	} catch (err) {
		logger.fatal({ msg: 'Failed to load the config', err });
		process.exit(1);
	}

	const { client, db } = await getConnection();

	startTracing({ service: 'workflow-runtime', db: client });

	registerServiceModels();

	const broker = startBroker();
	api.setBroker(broker);

	const storage = createStorage({ url: MONGO_URL, dbName: db.databaseName });
	api.registerService(new WorkflowRuntimeService(createMastra(config, storage, {})));

	await api.start();

	createHealthServer({
		nodeList: () => api.nodeList(),
		isTransporterConnected: () => broker.isTransporterConnected(),
		db,
	}).listen(PORT);
})();
