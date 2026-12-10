import { api, getConnection } from '@rocket.chat/core-services';
import { Logger } from '@rocket.chat/logger';
import { registerServiceModels } from '@rocket.chat/models';
import { handleUnhandledRejection, startBroker } from '@rocket.chat/network-broker';
import { startTracing } from '@rocket.chat/tracing';
import polka from 'polka';

import { i18n } from './i18n';

const PORT = process.env.PORT || 3036;

void (async () => {
	const { db, client } = await getConnection();

	startTracing({ service: 'omnichannel-transcript', db: client });

	registerServiceModels(db);

	api.setBroker(startBroker());

	// need to import service after models are registered
	const { OmnichannelTranscript } = await import('@rocket.chat/omnichannel-services');

	api.registerService(new OmnichannelTranscript(Logger, i18n), ['queue-worker']);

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

process.on('unhandledRejection', handleUnhandledRejection);
