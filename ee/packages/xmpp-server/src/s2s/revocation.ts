import { X509Certificate } from 'node:crypto';
import type tls from 'node:tls';

import type { Logger } from '../logger';
import type { OcspChecker, OcspStatus } from './ocsp';

/** Whether a peer whose certificate is otherwise trusted may keep it, and the reason given when it may not (fmn-spiral-6 transport-security R10) */
export type RevocationVerdict = { accept: true } | { accept: false; detail: 'CERT_REVOKED' | 'REVOCATION_UNKNOWN' };

/** The peer's own certificate and the one that issued it, when the handshake trusted them and the peer's is not itself a trust anchor */
function issuedPeerCertificate(socket: tls.TLSSocket): { cert: X509Certificate; issuer?: X509Certificate } | undefined {
	if (!socket.authorized) {
		return undefined;
	}
	const detailed = socket.getPeerCertificate(true);
	if (!detailed?.raw) {
		return undefined;
	}
	const cert = new X509Certificate(detailed.raw);
	const issuerRaw = detailed.issuerCertificate?.raw;
	const issuer = issuerRaw ? new X509Certificate(issuerRaw) : undefined;
	if (issuer && cert.fingerprint256 === issuer.fingerprint256) {
		return undefined;
	}
	return { cert, issuer: issuer && cert.checkIssued(issuer) ? issuer : undefined };
}

/**
 * Decides, under the FMN profile, whether a peer's certificate was revoked: OCSP first, then the configured revocation
 * list the handshake already applied, refusing the peer when neither can tell (fmn-spiral-6 transport-security R7, R10).
 */
export class PeerRevocationCheck {
	constructor(
		private readonly ocsp: OcspChecker,
		private readonly revocationListConfigured: boolean,
		private readonly logger: Logger,
	) {}

	async verdict(socket: tls.TLSSocket, stapled?: Buffer): Promise<RevocationVerdict> {
		let answer: OcspStatus;
		try {
			const peer = issuedPeerCertificate(socket);
			if (!peer) {
				return { accept: true };
			}
			answer = peer.issuer ? await this.ocsp.status(peer.cert, peer.issuer, stapled) : { status: 'undetermined', why: 'no-responder' };
		} catch {
			answer = { status: 'undetermined', why: 'unusable-response' };
		}

		if (answer.status === 'good') {
			return { accept: true };
		}
		if (answer.status === 'revoked') {
			return { accept: false, detail: 'CERT_REVOKED' };
		}
		this.logger.debug(
			{ why: answer.why, revocationList: this.revocationListConfigured },
			'OCSP could not tell whether the peer certificate was revoked',
		);
		return this.revocationListConfigured ? { accept: true } : { accept: false, detail: 'REVOCATION_UNKNOWN' };
	}
}
