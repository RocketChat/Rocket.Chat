import type tls from 'node:tls';

import type { ResolvedXMPPServerConfig } from '../config';

/** How strictly server-to-server links are secured: as before, or as FMN Spiral 6 asks (fmn-spiral-6 transport-security). */
export type TlsProfile = 'default' | 'fmn-spiral-6';

/** The TLS 1.2 suites RFC 9325 recommends, the only ones FMN Spiral 6 allows below TLS 1.3. */
export const FMN_TLS12_CIPHERS = [
	'ECDHE-ECDSA-AES128-GCM-SHA256',
	'ECDHE-RSA-AES128-GCM-SHA256',
	'ECDHE-ECDSA-AES256-GCM-SHA384',
	'ECDHE-RSA-AES256-GCM-SHA384',
].join(':');

/** FMN Spiral 6 PRF-165 caps a session at 48 hours. */
export const FMN_MAX_SESSION_AGE_MS = 48 * 60 * 60 * 1000;

type ProfileConfig = Pick<ResolvedXMPPServerConfig, 'tlsProfile' | 'tls'>;

/** The TLS options every handshake of this server uses, in both directions. */
export function tlsSecurityOptions(config: ProfileConfig): Pick<tls.SecureContextOptions, 'minVersion' | 'ciphers' | 'crl'> {
	return {
		...(config.tlsProfile === 'fmn-spiral-6' && { minVersion: 'TLSv1.2', ciphers: FMN_TLS12_CIPHERS }),
		...(config.tls?.crl && { crl: config.tls.crl }),
	};
}

/** Whether every peer must present a trusted certificate naming its domain, whatever else authenticates it. */
export function requiresTrustedPeer(config: Pick<ResolvedXMPPServerConfig, 'tlsProfile'>): boolean {
	return config.tlsProfile === 'fmn-spiral-6';
}
