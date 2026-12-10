import os from 'os';

import { api, getConnection } from '@rocket.chat/core-services';
import {
	ConnectionLifecycle,
	ConnectionRegistry,
	Server,
	createStreamAdapter,
	registerAccountMethods,
	registerAutoupdatePublication,
	registerLoginServiceConfigurationPublication,
	registerPresenceMethods,
} from '@rocket.chat/ddp-server';
import { InstanceStatus } from '@rocket.chat/instance-status';
import { registerServiceModels } from '@rocket.chat/models';
import { handleUnhandledRejection, startBroker } from '@rocket.chat/network-broker';
import { NotificationsModule } from '@rocket.chat/streamer';
import { startTracing } from '@rocket.chat/tracing';

import { DDPStreamer } from './DDPStreamer';
import { sessionAccounts } from './methods/accounts';
import { callMeteorMethod } from './methods/meteorFallback';

void (async () => {
	const { db, client } = await getConnection();

	startTracing({ service: 'ddp-streamer', db: client });

	registerServiceModels(db);

	api.setBroker(
		startBroker({
			nodeID: `${os.hostname().toLowerCase()}-${InstanceStatus.id()}`,
		}),
	);

	const server = new Server(callMeteorMethod);
	const lifecycle = new ConnectionLifecycle();
	const registry = new ConnectionRegistry(lifecycle);

	const collections = {
		loginServices: registerLoginServiceConfigurationPublication(server),
		clientVersions: registerAutoupdatePublication(server),
	};
	registerAccountMethods(server, lifecycle, sessionAccounts);
	registerPresenceMethods(server);

	const notifications = new NotificationsModule(createStreamAdapter(server), InstanceStatus.id());

	notifications.configure();

	api.registerService(new DDPStreamer(server, lifecycle, registry, collections, notifications), ['meteor']);

	await api.start();
})();

process.on('unhandledRejection', handleUnhandledRejection);

process.on('uncaughtException', async (error) => {
	console.error('=== UnCaughtException ===');
	console.error(error);
	console.error('-------------------------');
	console.error('Errors like this can cause oplog processing errors.');
	console.error('===========================');

	if (process.env.TEST_MODE || process.env.NODE_ENV === 'development' || process.env.EXIT_UNHANDLEDPROMISEREJECTION) {
		process.exit(1);
	}
});
