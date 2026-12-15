import './appcache';
import './callbacks';
import { isRunningMs } from '../lib/isRunningMs';
import './coreApps';
import { ensureMessagesTextIndex } from './ensureMessagesTextIndex';
import './presenceTroubleshoot';
import './disconnectGracePeriod';
import '../hooks';
import '../lib/rooms/roomTypes';
import '../lib/settingsRegenerator';
import { generateFederationKeys } from './generateKeys';
import { performMigrationProcedure } from './migrations';

export const startup = async () => {
	await performMigrationProcedure();

	await generateFederationKeys();

	// NOTE: cron jobs are started from main.ts after startRocketChat(), so jobs
	// that contact Rocket.Chat Cloud on boot (e.g. the usage report) run only
	// after the license — including the offline flag — has been applied.
	setImmediate(() => ensureMessagesTextIndex());
	// only starts network broker if running in micro services mode
	if (!isRunningMs()) {
		await import('./localServices');
	}
};
