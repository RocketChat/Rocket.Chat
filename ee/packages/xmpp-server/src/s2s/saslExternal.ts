import type tls from 'node:tls';
import { checkServerIdentity } from 'node:tls';

import { normalizeDomain } from '../jid/normalize';

/**
 * Whether the peer's trusted certificate names `domain`, by dNSName or, without one, by CN.
 *
 * TODO: match SRVName and XmppAddr and refuse the CN, per ADR 0005
 * See ../../docs/adr/0005-peer-certificates-name-a-domain-by-dnsname-srvname-or-xmppaddr.md
 */
export function verifyPeerCertForDomain(socket: tls.TLSSocket, domain: string): boolean {
	return peerCertificateProblem(socket, domain) === undefined;
}

/** Why the peer's certificate does not prove `domain`, or `undefined` when it does. */
export type PeerCertificateProblem = 'no-certificate' | 'untrusted-certificate' | 'name-mismatch';

/** What is wrong with the certificate the peer presented for `domain`, judged as {@link verifyPeerCertForDomain} judges it. */
export function peerCertificateProblem(socket: tls.TLSSocket, domain: string): PeerCertificateProblem | undefined {
	const cert = socket.getPeerCertificate(false);
	if (!cert || Object.keys(cert).length === 0) {
		return 'no-certificate';
	}
	if (!socket.authorized) {
		return 'untrusted-certificate';
	}
	try {
		return checkServerIdentity(normalizeDomain(domain), cert) === undefined ? undefined : 'name-mismatch';
	} catch {
		return 'name-mismatch';
	}
}
