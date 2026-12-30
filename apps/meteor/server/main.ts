// Opens the Mongo connection with its options, so it has to load before anything uses a model.
import './database/connection';
import './tracing';
import './models';
/**
 * ./settings uses top level await, in theory the settings creation
 * and the startup should be done in parallel
 */
import './settings/definitions';
import './lib/http/baseMiddlewares';
import { startupApp } from '../ee/server';
import { startRocketChat } from '../startRocketChat';
import { startRestAPI } from './api/api';
import { configureServer } from './configuration';
import { startListening } from './lib/http/httpServer';
import { SystemLogger } from './lib/logger/system';
import { registerServices } from './services/startup';
import { settings } from './settings';
import { startup } from './startup';
import { startCronJobs } from './startup/cron';
import './routes';
import './lib/realtime/routes';
import './startup/rateLimiter';
import './startup/robots';
import './importPackages';
import './meteor-methods';
import './publications';
import './lib/pushConfig';
import './features/EmailInbox/index';

try {
	await Promise.all([configureServer(settings), registerServices(), startup()]);

	await startRocketChat();

	setImmediate(() => {
		startCronJobs().catch((err) => {
			SystemLogger.error({ msg: 'Failed to start cron jobs', err });
		});
	});

	await startupApp();
	startRestAPI();
	// not a static import: it would evaluate the modules it needs ahead of importPackages and reorder their side effects
	const { runStartupTasks } = await import('./startup/startupTasks');
	await runStartupTasks();

	await startListening();
} catch (err) {
	// a server that failed to boot would otherwise stay up without ever listening
	SystemLogger.fatal({ msg: 'Server failed to start', err });
	process.exit(1);
}
