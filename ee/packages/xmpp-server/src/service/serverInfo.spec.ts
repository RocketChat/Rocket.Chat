import { XMPPServerService } from './XMPPServerService';
import { readXMPPServerConfiguration } from './configuration';
import type { XMPPServerConfiguration, XMPPSettingKey } from './configuration';

jest.mock('@rocket.chat/core-services', () => ({
	ServiceClass: class {
		onEvent() {
			return undefined;
		}
	},
	License: { hasModule: async () => false },
	Settings: { get: async () => undefined },
	api: { broadcast: jest.fn() },
	Message: {},
	Room: {},
	Abac: {},
}));

jest.mock('@rocket.chat/logger', () => ({
	Logger: class {
		debug = jest.fn();

		info = jest.fn();

		warn = jest.fn();

		error = jest.fn();
	},
}));

const CONFIG = {
	enabled: true,
	domain: 'rc.tld',
	port: 5269,
	tlsCert: '',
	tlsKey: '',
	tlsCa: '',
	tlsCrl: '',
	fmnProfile: false,
	location: 'Brussels, BE',
	registrationUrl: 'https://rc.tld/register',
	informationUrl: 'https://rc.tld/about',
	mucSubdomain: 'conference',
	domainAllowList: [],
	presenceEnabled: true,
	messageIdSecret: '',
} as unknown as XMPPServerConfiguration;

type Internals = {
	server: { isRunning: boolean } | undefined;
	fingerprint: string | undefined;
	fingerprintOf(config: XMPPServerConfiguration): string;
	applyConfiguration(config: XMPPServerConfiguration): Promise<void>;
	toCoreConfig(config: XMPPServerConfiguration): { serverInfo?: () => Record<string, string | undefined> };
};

describe('Server contact information (fmn-spiral-6 server-info)', () => {
	it('reads the location, registration and information settings (R4)', async () => {
		const values: Partial<Record<XMPPSettingKey, string>> = {
			XMPP_Server_Location: 'Brussels, BE',
			XMPP_Server_Registration_URL: 'https://rc.tld/register',
			XMPP_Server_Information_URL: 'https://rc.tld/about',
		};
		expect(await readXMPPServerConfiguration((key) => values[key], true)).toMatchObject({
			location: 'Brussels, BE',
			registrationUrl: 'https://rc.tld/register',
			informationUrl: 'https://rc.tld/about',
		});
		expect(await readXMPPServerConfiguration(() => undefined, true)).toMatchObject({
			location: '',
			registrationUrl: '',
			informationUrl: '',
		});
	});

	it('publishes a changed setting without restarting the server (R4)', async () => {
		const internals = new XMPPServerService() as unknown as Internals;
		const server = { isRunning: true };
		internals.server = server;
		internals.fingerprint = internals.fingerprintOf(CONFIG);
		const { serverInfo } = internals.toCoreConfig(CONFIG);

		await internals.applyConfiguration({ ...CONFIG, location: 'Mons, BE' });

		expect(internals.server).toBe(server);
		expect(serverInfo?.()).toEqual({
			location: 'Mons, BE',
			registrationUrl: 'https://rc.tld/register',
			informationUrl: 'https://rc.tld/about',
		});
	});
});
