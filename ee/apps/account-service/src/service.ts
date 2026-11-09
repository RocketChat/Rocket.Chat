import { api } from '@rocket.chat/core-services';
import { getConnection, registerServiceModels } from '@rocket.chat/models';
import { startBroker } from '@rocket.chat/network-broker';
import { startTracing } from '@rocket.chat/tracing';
import polka from 'polka';

const PORT = process.env.PORT || 3033;

void (async () => {
	const { client } = await getConnection();

	startTracing({ service: 'account-service', db: client });

	registerServiceModels();

	api.setBroker(startBroker());

	// need to import service after models are registered
	const { Account } = await import('./Account.js');

	api.registerService(new Account());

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
