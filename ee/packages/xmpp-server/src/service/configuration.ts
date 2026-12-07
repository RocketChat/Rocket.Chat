import { XMPP_SERVER_DEFAULTS } from '../config';

export type XMPPServerConfiguration = {
	enabled: boolean;
	domain: string;
	port: number;
	tlsCert: string;
	tlsKey: string;
	/** Trust anchors for peer certificates, PEM; empty trusts the system's (fmn-spiral-6 profile R2) */
	tlsCa: string;
	/** Revocation lists every peer certificate is checked against, PEM (R2) */
	tlsCrl: string;
	/** Whether, under the profile, peer certificates are checked with their OCSP responders (fmn-spiral-6 transport-security R11) */
	tlsOcsp: boolean;
	/** Whether the server runs the FMN Spiral 6 profile (R1) */
	fmnProfile: boolean;
	/** Where the service is, and where to read about it or ask for an account (fmn-spiral-6 server-info R4) */
	location: string;
	registrationUrl: string;
	informationUrl: string;
	mucSubdomain: string;
	domainAllowList: string[];
	presenceEnabled: boolean;
	/** Whether remote servers may search this server's users (fmn-spiral-6 remote-rooms R7) */
	userSearch: boolean;
	/** Whether the pub-sub service publishes forms (fmn-spiral-6 pubsub-forms R1) */
	forms: boolean;
	messageIdSecret: string;
};

export const XMPP_SETTING_KEYS = [
	'XMPP_Server_Enabled',
	'XMPP_Server_Domain',
	'XMPP_Server_Port',
	'XMPP_Server_TLS_Certificate',
	'XMPP_Server_TLS_Key',
	'XMPP_Server_TLS_CA',
	'XMPP_Server_TLS_CRL',
	'XMPP_Server_TLS_OCSP',
	'XMPP_Server_FMN_Profile',
	'XMPP_Server_Location',
	'XMPP_Server_Registration_URL',
	'XMPP_Server_Information_URL',
	'XMPP_Server_MUC_Subdomain',
	'XMPP_Server_Domain_Allow_List',
	'XMPP_Server_Presence_Enabled',
	'XMPP_Server_User_Search',
	'XMPP_Server_Forms',
	'XMPP_Server_Message_Id_Secret',
] as const;

export type XMPPSettingKey = (typeof XMPP_SETTING_KEYS)[number];

export const isXMPPSettingKey = (key: string): key is XMPPSettingKey => (XMPP_SETTING_KEYS as readonly string[]).includes(key);

const parseAllowList = (raw: string): string[] =>
	raw
		.split(',')
		.map((entry) => entry.trim())
		.filter(Boolean);

export async function readXMPPServerConfiguration(
	getSetting: (key: XMPPSettingKey) => unknown,
	hasFederationModule: boolean,
): Promise<XMPPServerConfiguration> {
	const get = async <T>(key: XMPPSettingKey, fallback: T): Promise<T> => ((await getSetting(key)) as T | undefined) ?? fallback;

	return {
		enabled: hasFederationModule && (await get('XMPP_Server_Enabled', false)),
		domain: await get('XMPP_Server_Domain', ''),
		port: await get('XMPP_Server_Port', XMPP_SERVER_DEFAULTS.port),
		tlsCert: await get('XMPP_Server_TLS_Certificate', ''),
		tlsKey: await get('XMPP_Server_TLS_Key', ''),
		tlsCa: await get('XMPP_Server_TLS_CA', ''),
		tlsCrl: await get('XMPP_Server_TLS_CRL', ''),
		tlsOcsp: await get('XMPP_Server_TLS_OCSP', true),
		fmnProfile: await get('XMPP_Server_FMN_Profile', false),
		location: await get('XMPP_Server_Location', ''),
		registrationUrl: await get('XMPP_Server_Registration_URL', ''),
		informationUrl: await get('XMPP_Server_Information_URL', ''),
		mucSubdomain: await get('XMPP_Server_MUC_Subdomain', XMPP_SERVER_DEFAULTS.mucSubdomain),
		domainAllowList: parseAllowList(await get('XMPP_Server_Domain_Allow_List', '')),
		presenceEnabled: await get('XMPP_Server_Presence_Enabled', true),
		userSearch: await get('XMPP_Server_User_Search', false),
		forms: await get('XMPP_Server_Forms', false),
		messageIdSecret: await get('XMPP_Server_Message_Id_Secret', ''),
	};
}
