import { resolveConfig } from '../config';
import type { Logger } from '../logger';
import { FMN_MAX_SESSION_AGE_MS, FMN_TLS12_CIPHERS, requiresTrustedPeer, tlsSecurityOptions } from './tlsProfile';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const tls = { cert: 'cert', key: 'key' };

describe('TLS profile (fmn-spiral-6 transport-security)', () => {
	it('leaves TLS as it was, and sessions unbounded, under the default profile (R6)', () => {
		const config = resolveConfig({ domain: 'rc.tld', tls, logger: silentLogger });

		expect(config.tlsProfile).toBe('default');
		expect(tlsSecurityOptions(config)).toEqual({});
		expect(requiresTrustedPeer(config)).toBe(false);
		expect(config.maxSessionAgeMs).toBe(0);
	});

	it('allows TLS 1.3 and only the four RFC 9325 suites of TLS 1.2 under the FMN profile (R1)', () => {
		const config = resolveConfig({ domain: 'rc.tld', tls, tlsProfile: 'fmn-spiral-6', logger: silentLogger });

		expect(tlsSecurityOptions(config)).toEqual({ minVersion: 'TLSv1.2', ciphers: FMN_TLS12_CIPHERS });
		expect(FMN_TLS12_CIPHERS.split(':')).toEqual([
			'ECDHE-ECDSA-AES128-GCM-SHA256',
			'ECDHE-RSA-AES128-GCM-SHA256',
			'ECDHE-ECDSA-AES256-GCM-SHA384',
			'ECDHE-RSA-AES256-GCM-SHA384',
		]);
	});

	it('requires a trusted peer certificate under the FMN profile (R2)', () => {
		expect(requiresTrustedPeer(resolveConfig({ domain: 'rc.tld', tls, tlsProfile: 'fmn-spiral-6', logger: silentLogger }))).toBe(true);
	});

	it('checks peer certificates against a revocation list when one is given, under either profile (R3)', () => {
		const config = resolveConfig({ domain: 'rc.tld', tls: { ...tls, crl: 'crl' }, logger: silentLogger });

		expect(tlsSecurityOptions(config)).toEqual({ crl: 'crl' });
	});

	it('caps sessions at 48 hours under the FMN profile unless another age is set (R5)', () => {
		expect(resolveConfig({ domain: 'rc.tld', tls, tlsProfile: 'fmn-spiral-6', logger: silentLogger }).maxSessionAgeMs).toBe(
			FMN_MAX_SESSION_AGE_MS,
		);
		expect(FMN_MAX_SESSION_AGE_MS).toBe(48 * 60 * 60 * 1000);
		expect(
			resolveConfig({ domain: 'rc.tld', tls, tlsProfile: 'fmn-spiral-6', maxSessionAgeMs: 1000, logger: silentLogger }).maxSessionAgeMs,
		).toBe(1000);
	});

	it('refuses the FMN profile without TLS (R1)', () => {
		expect(() => resolveConfig({ domain: 'rc.tld', requireTls: false, tlsProfile: 'fmn-spiral-6', logger: silentLogger })).toThrow(
			'requires TLS',
		);
	});
});
