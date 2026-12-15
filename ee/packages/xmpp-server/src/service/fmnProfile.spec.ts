import { mockModel } from '@rocket.chat/models/testing';

import { XMPPServerService } from './XMPPServerService';
import type { XMPPServerConfiguration } from './configuration';
import { fmnProfileDeviations } from './helpers/fmnProfile';
import type { FmnProfileInput } from './helpers/fmnProfile';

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

const warn = jest.fn();
const info = jest.fn();
jest.mock('@rocket.chat/logger', () => ({
	Logger: class {
		debug = jest.fn();

		info = (...args: unknown[]) => info(...args);

		warn = (...args: unknown[]) => warn(...args);

		error = jest.fn();
	},
}));

const CONFIG: XMPPServerConfiguration = {
	enabled: true,
	domain: 'rc.tld',
	port: 5269,
	tlsCert: 'CERT',
	tlsKey: 'KEY',
	tlsCa: 'CA',
	tlsCrl: 'CRL',
	tlsOcsp: true,
	fmnProfile: true,
	mucSubdomain: 'conference',
	domainAllowList: ['nato.tld', 'ally.tld'],
	presenceEnabled: true,
	userSearch: true,
	messageIdSecret: '',
};

const MEETS: FmnProfileInput = { config: CONFIG, labelsOn: true, labelsRequired: true, clearedDomains: new Set(['nato.tld', 'ally.tld']) };

type Internals = {
	configuration: XMPPServerConfiguration | undefined;
	securityLabelsOn: boolean;
	securityLabelsRequired: boolean;
	reportFmnProfile(): void;
	toCoreConfig(config: XMPPServerConfiguration): Record<string, unknown>;
};

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('FMN Spiral 6 profile (fmn-spiral-6 profile)', () => {
	beforeEach(() => {
		warn.mockClear();
		info.mockClear();
	});

	it('finds nothing to report in a workspace that meets the profile', () => {
		expect(fmnProfileDeviations(MEETS)).toEqual([]);
	});

	it('reports each setting the profile needs and does not find (R3)', () => {
		const ids = (input: Partial<FmnProfileInput> & { config?: Partial<XMPPServerConfiguration> }) =>
			fmnProfileDeviations({ ...MEETS, ...input, config: { ...CONFIG, ...input.config } }).map(({ id }) => id);

		expect(ids({ config: { tlsKey: ' ' } })).toEqual(['tls']);
		expect(ids({ config: { tlsCa: '', tlsCrl: '', tlsOcsp: false } })).toEqual(['trust-anchors', 'revocation']);
		expect(ids({ config: { domainAllowList: [] } })).toEqual(['open-federation']);
		expect(ids({ labelsRequired: false })).toEqual(['labels-optional']);
		expect(ids({ clearedDomains: new Set(['nato.tld']) })).toEqual(['peer-clearance']);
		// While labels are off, what depends on them is not reported on its own
		expect(ids({ labelsOn: false, labelsRequired: false, clearedDomains: new Set() })).toEqual(['labels-off']);
	});

	it('counts OCSP alone as checking revocation (R3; transport-security R11)', () => {
		const ids = (config: Partial<XMPPServerConfiguration>) =>
			fmnProfileDeviations({ ...MEETS, config: { ...CONFIG, ...config } }).map(({ id }) => id);

		expect(ids({ tlsCrl: '', tlsOcsp: true })).toEqual([]);
		expect(ids({ tlsCrl: 'CRL', tlsOcsp: false })).toEqual([]);
		expect(ids({ tlsCrl: '', tlsOcsp: false })).toEqual(['revocation']);
	});

	it('turns OCSP on or off under the profile as the setting says (transport-security R11)', () => {
		const internals = new XMPPServerService({ forwardToRocketChat: false }) as unknown as Internals;

		expect(internals.toCoreConfig(CONFIG)).toMatchObject({ ocsp: true });
		expect(internals.toCoreConfig({ ...CONFIG, tlsOcsp: false })).toMatchObject({ ocsp: false });
		expect(internals.toCoreConfig({ ...CONFIG, fmnProfile: false })).not.toHaveProperty('ocsp');
	});

	it('reports user search off as a deviation (R3; fmn-spiral-6 remote-rooms R7)', () => {
		const ids = fmnProfileDeviations({ ...MEETS, config: { ...CONFIG, userSearch: false } }).map(({ id }) => id);

		expect(ids).toEqual(['user-search']);
	});

	it('names the allowed domains that hold no clearance', () => {
		expect(fmnProfileDeviations({ ...MEETS, clearedDomains: new Set() })[0].detail).toContain('nato.tld, ally.tld');
	});

	it('runs the TLS profile and room administration, with the trust anchors and revocation list, only when the profile is on (R1, R2)', () => {
		const internals = new XMPPServerService({ forwardToRocketChat: false }) as unknown as Internals;

		expect(internals.toCoreConfig(CONFIG)).toMatchObject({
			tlsProfile: 'fmn-spiral-6',
			roomAdministration: true,
			tls: { cert: 'CERT', key: 'KEY', ca: 'CA', crl: 'CRL' },
		});

		const off = internals.toCoreConfig({ ...CONFIG, fmnProfile: false, tlsCa: '', tlsCrl: '' });
		expect(off).not.toHaveProperty('tlsProfile');
		expect(off).not.toHaveProperty('roomAdministration');
		expect(off.tls).toEqual({ cert: 'CERT', key: 'KEY' });
	});

	it('answers whether the profile is on and what keeps the workspace from it (R5)', async () => {
		const service = new XMPPServerService({ forwardToRocketChat: false });
		const internals = service as unknown as Internals;
		await expect(service.fmnProfileStatus()).resolves.toEqual({ on: false, deviations: [] });

		internals.configuration = CONFIG;
		await expect(service.fmnProfileStatus()).resolves.toMatchObject({ on: true, deviations: [{ id: 'labels-off' }] });
	});

	it('logs the deviations while the profile is on, once per change, and once that the workspace meets it (R4)', async () => {
		let clearances: { _id: string; abacAttributes: [] }[] = [];
		mockModel('XmppPeerClearances', { findAll: async () => clearances });
		const internals = new XMPPServerService({ forwardToRocketChat: false }) as unknown as Internals;
		internals.configuration = CONFIG;

		internals.reportFmnProfile();
		internals.reportFmnProfile();
		await flush();
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn).toHaveBeenCalledWith(expect.objectContaining({ deviations: [expect.objectContaining({ id: 'labels-off' })] }));

		Object.assign(internals, { securityLabelsOn: true, securityLabelsRequired: true });
		clearances = [
			{ _id: 'nato.tld', abacAttributes: [] },
			{ _id: 'ally.tld', abacAttributes: [] },
		];
		internals.reportFmnProfile();
		await flush();
		expect(info).toHaveBeenCalledWith('The workspace meets the FMN Spiral 6 profile');

		internals.configuration = { ...CONFIG, fmnProfile: false };
		internals.reportFmnProfile();
		await flush();
		expect(warn).toHaveBeenCalledTimes(1);
	});
});
