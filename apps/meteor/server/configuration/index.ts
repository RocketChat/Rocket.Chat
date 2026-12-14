import { configureCAS } from './cas';
import { configureAssets } from './configureAssets';
import { configureBoilerplate } from './configureBoilerplate';
import { configureCDN } from './configureCDN';
import { configureCORS } from './configureCORS';
import { configureDirectReply } from './configureDirectReply';
import { configureIRC } from './configureIRC';
import { configureLogLevel } from './configureLogLevel';
import { configurePassport } from './configurePassport';
import { configureSMTP } from './configureSMTP';
import { configureOAuth } from './oauth';
import { configurePushNotifications } from './pushNotification';
import { configureVideoConference } from './videoConference';
import type { ICachedSettings } from '../settings/CachedSettings';

export async function configureServer(settings: ICachedSettings) {
	configureBoilerplate(settings);
	configureSMTP(settings);
	configurePassport(settings);
	configureVideoConference();
	// not a static import: it would evaluate the REST API ahead of importPackages and reorder its side effects
	const { mountOAuth2Server } = await import('../lib/auth/oauth2-server/oauth2-server');
	mountOAuth2Server();

	await Promise.all([
		configureLogLevel(settings),
		configureCAS(settings),
		configureOAuth(settings),
		configureAssets(settings),
		configureCORS(settings),
		configureCDN(settings),
		configurePushNotifications(settings),
		configureDirectReply(settings),
		configureIRC(settings),
	]);
}
