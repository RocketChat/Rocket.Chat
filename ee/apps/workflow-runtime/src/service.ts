import { api } from '@rocket.chat/core-services';
import { Logger } from '@rocket.chat/logger';
import { getConnection, registerServiceModels } from '@rocket.chat/models';
import { startBroker } from '@rocket.chat/network-broker';
import { startTracing } from '@rocket.chat/tracing';
import polka from 'polka';

import { loadConfig } from './config';

const PORT = process.env.PORT || 3041;

const logger = new Logger('WorkflowRuntime');

void (async () => {
	try {
		loadConfig(process.env);
	} catch (err) {
		logger.fatal({ msg: 'Failed to load the config', err });
		process.exit(1);
	}

	const { client } = await getConnection();

	startTracing({ service: 'workflow-runtime', db: client });

	registerServiceModels();

	api.setBroker(startBroker());

	await api.start();

	polka()
		.get('/health', async function (_req, res) {
			try {
				await api.nodeList();
				res.end('ok');
			} catch (err) {
				console.error('Service not healthy', err);

				res.writeHead(500);
				res.end('not healthy');
			}
		})
		.listen(PORT);
})();
