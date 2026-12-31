import { License } from '@rocket.chat/license';

import { settings } from '../../../../server/settings';

export type LiveKitConfig = {
	enabled: boolean;
	url: string;
	/** Where this server reaches LiveKit's server API, which need not be where browsers reach LiveKit. */
	apiUrl: string;
	apiKey: string;
	apiSecret: string;
	tokenTtlHours: number;
};

const DEFAULT_TOKEN_TTL_HOURS = 6;

/** LiveKit's server API is served over HTTP from the address its clients reach over WebSocket. */
const apiUrlOf = (url: string): string => url.replace(/^ws(s?):\/\//i, 'http$1://');

export function getLiveKitConfig(): LiveKitConfig {
	const tokenTtlHours = settings.get<number>('VideoConf_LiveKit_Token_TTL');
	const url = (settings.get<string>('VideoConf_LiveKit_Url') || '').trim();

	return {
		enabled: settings.get<boolean>('VideoConf_LiveKit_Enabled'),
		url,
		apiUrl: ((settings.get<string>('VideoConf_LiveKit_Api_Url') || '').trim() || apiUrlOf(url)).replace(/\/+$/, ''),
		apiKey: (settings.get<string>('VideoConf_LiveKit_Api_Key') || '').trim(),
		apiSecret: (settings.get<string>('VideoConf_LiveKit_Api_Secret') || '').trim(),
		// A lifetime of zero or less would mint tokens that are already expired.
		tokenTtlHours: tokenTtlHours > 0 ? tokenTtlHours : DEFAULT_TOKEN_TTL_HOURS,
	};
}

/** Whether the workspace's license includes LiveKit calls, which are sold apart from the rest of video conferencing. */
export function isLiveKitLicensed(): boolean {
	return License.hasModule('video-conference-native');
}

export function isLiveKitFullyConfigured(): boolean {
	const cfg = getLiveKitConfig();
	if (!cfg.enabled) {
		return false;
	}
	if (!cfg.url || !cfg.apiKey || !cfg.apiSecret) {
		return false;
	}
	return true;
}
