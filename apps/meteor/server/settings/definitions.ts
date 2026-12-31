import { createAccountSettings } from './accounts';
import { createAISettings } from './ai';
import { createAnalyticsSettings } from './analytics';
import { createAssetsSettings } from './assets';
import { createBotsSettings } from './bots';
import { createCasSettings } from './cas';
import { createEmojiSettings } from './custom-emoji';
import { createSoundsSettings } from './custom-sounds';
import { createDiscussionsSettings } from './discussions';
import { createE2ESettings } from './e2e';
import { createEmailSettings } from './email';
import { createFederationServiceSettings } from './federation-service';
import { createFileUploadSettings } from './file-upload';
import { createGeneralSettings } from './general';
import { createIRCSettings } from './irc';
import { createLayoutSettings } from './layout';
import { createLogSettings } from './logs';
import { createMessageSettings } from './message';
import { createMetaSettings } from './meta';
import { createMiscSettings } from './misc';
import { createMobileSettings } from './mobile';
import { createOauthSettings } from './oauth';
import { createOmniSettings } from './omnichannel';
import { createPushSettings } from './push';
import { createRateLimitSettings } from './rate';
import { createRetentionSettings } from './retention-policy';
import { createSetupWSettings } from './setup-wizard';
import { createSlackBridgeSettings } from './slackbridge';
import { createSmarshSettings } from './smarsh';
import { createThreadSettings } from './threads';
import { createTroubleshootSettings } from './troubleshoot';
import { createUserDataSettings } from './userDataDownload';
import { createVConfSettings } from './video-conference';

await Promise.all([
	createFederationServiceSettings(),
	createAccountSettings(),
	createAISettings(),
	createAnalyticsSettings(),
	createAssetsSettings(),
	createBotsSettings(),
	createCasSettings(),
	createEmojiSettings(),
	createSoundsSettings(),
	createDiscussionsSettings(),
	createEmailSettings(),
	createE2ESettings(),
	createFileUploadSettings(),
	createGeneralSettings(),
	createIRCSettings(),
	createLogSettings(),
	createLayoutSettings(),
	createMessageSettings(),
	createMetaSettings(),
	createMobileSettings(),
	createOauthSettings(),
	createOmniSettings(),
	createPushSettings(),
	createRateLimitSettings(),
	createRetentionSettings(),
	createSetupWSettings(),
	createSlackBridgeSettings(),
	createSmarshSettings(),
	createThreadSettings(),
	createTroubleshootSettings(),
	createVConfSettings(),
	createUserDataSettings(),
]);

// Misc settings verify the deployment fingerprint against Site_Url, so they must run
// after the general settings that register it.
await createMiscSettings();
