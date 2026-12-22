import { XMPP_SERVER_DEFAULTS } from '../config';

export type XMPPServerConfiguration = {
	enabled: boolean;
	/** Switched on in the settings, but the license lacks the `xmpp-federation` module. */
	awaitingLicense: boolean;
	domain: string;
	port: number;
	tlsCert: string;
	tlsKey: string;
	mucSubdomain: string;
	domainAllowList: string[];
	presenceEnabled: boolean;
	chatStatesEnabled: boolean;
	messageIdSecret: string;
};

export const XMPP_SETTING_KEYS = [
	'XMPP_Server_Enabled',
	'XMPP_Server_Domain',
	'XMPP_Server_Port',
	'XMPP_Server_TLS_Certificate',
	'XMPP_Server_TLS_Key',
	'XMPP_Server_MUC_Subdomain',
	'XMPP_Server_Domain_Allow_List',
	'XMPP_Server_Presence_Enabled',
	'XMPP_Server_Chat_States_Enabled',
	'XMPP_Server_Message_Id_Secret',
] as const;

export type XMPPSettingKey = (typeof XMPP_SETTING_KEYS)[number];

export const isXMPPSettingKey = (key: string): key is XMPPSettingKey => (XMPP_SETTING_KEYS as readonly string[]).includes(key);

const parseAllowList = (raw: string): string[] => {
	const entries = raw
		.split(',')
		.map((entry) => entry.trim().toLowerCase())
		.filter(Boolean);
	return [...new Set(entries)].sort();
};

export async function readXMPPServerConfiguration(
	getSetting: (key: XMPPSettingKey) => unknown,
	hasXMPPFederationModule: boolean,
): Promise<XMPPServerConfiguration> {
	const get = async <T>(key: XMPPSettingKey, fallback: T): Promise<T> => ((await getSetting(key)) as T | undefined) ?? fallback;
	const switchedOn = await get('XMPP_Server_Enabled', false);

	return {
		enabled: hasXMPPFederationModule && switchedOn,
		awaitingLicense: switchedOn && !hasXMPPFederationModule,
		domain: await get('XMPP_Server_Domain', ''),
		port: await get('XMPP_Server_Port', XMPP_SERVER_DEFAULTS.port),
		tlsCert: await get('XMPP_Server_TLS_Certificate', ''),
		tlsKey: await get('XMPP_Server_TLS_Key', ''),
		mucSubdomain: await get('XMPP_Server_MUC_Subdomain', XMPP_SERVER_DEFAULTS.mucSubdomain),
		domainAllowList: parseAllowList(await get('XMPP_Server_Domain_Allow_List', '')),
		presenceEnabled: await get('XMPP_Server_Presence_Enabled', true),
		chatStatesEnabled: await get('XMPP_Server_Chat_States_Enabled', XMPP_SERVER_DEFAULTS.chatStatesEnabled),
		messageIdSecret: await get('XMPP_Server_Message_Id_Secret', ''),
	};
}
