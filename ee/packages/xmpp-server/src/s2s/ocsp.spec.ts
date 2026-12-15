import { X509Certificate } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type tls from 'node:tls';

import type { Logger } from '../logger';
import { OcspChecker, ocspRequest, ocspResponderUrls, readOcspResponse } from './ocsp';
import type { OcspTransport } from './ocsp';
import { PeerRevocationCheck } from './revocation';

const FIXTURES = path.join(__dirname, '..', '..', 'tests', 'fixtures', 'ocsp');
const fixture = (name: string): Buffer => fs.readFileSync(path.join(FIXTURES, name));

const issuer = new X509Certificate(fixture('ca.cert.pem'));
const peer = new X509Certificate(fixture('peer.cert.pem'));
const peerWithoutResponder = new X509Certificate(fixture('peer-without-responder.cert.pem'));

/** Inside every fixture response's validity: thisUpdate 2026-12-01, nextUpdate 2026-12-08 */
const NOW = Date.UTC(2026, 11, 2);

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const answering = (...responses: Array<Buffer | Error>): jest.MockedFunction<OcspTransport> => {
	const transport = jest.fn<ReturnType<OcspTransport>, Parameters<OcspTransport>>();
	for (const response of responses) {
		transport.mockImplementationOnce(async () => {
			if (response instanceof Error) {
				throw response;
			}
			return response;
		});
	}
	return transport;
};

const socketPresenting = (cert: X509Certificate, issuedBy: X509Certificate | undefined, authorized = true): tls.TLSSocket =>
	({
		authorized,
		getPeerCertificate: () => ({ raw: cert.raw, ...(issuedBy && { issuerCertificate: { raw: issuedBy.raw } }) }),
	}) as unknown as tls.TLSSocket;

describe('OCSP (fmn-spiral-6 transport-security)', () => {
	describe('the request', () => {
		it('asks the responder the peer certificate names (R7)', () => {
			expect(ocspResponderUrls(peer)).toEqual(['http://ocsp.test/']);
			expect(ocspResponderUrls(peerWithoutResponder)).toEqual([]);
		});

		it('identifies the peer certificate by its issuer and serial number (R7)', () => {
			const request = ocspRequest(peer, issuer).toString('hex');
			// SHA-1 CertID: algorithm, issuer name hash, issuer key hash, then the serial, 0x10
			expect(request).toMatch(/^3042/);
			expect(request.endsWith('020110')).toBe(true);
		});
	});

	describe('reading a response (R8)', () => {
		it.each([
			['good.der', 'good'],
			['revoked.der', 'revoked'],
			['unknown.der', 'unknown'],
			['delegated-good.der', 'good'],
			['delegated-revoked.der', 'revoked'],
		])('takes %s, signed by the issuer or the responder it delegated to, as %s (R8)', (name, status) => {
			expect(readOcspResponse(fixture(name), peer, issuer, NOW)).toEqual({ status, until: Date.UTC(2026, 11, 8) });
		});

		it.each([
			['look-alike-responder.der', 'a responder the issuer did not delegate OCSP signing to'],
			['stranger.der', 'an authority that did not issue the certificate'],
			['other-certificate.der', 'another certificate'],
			['expired.der', 'a next update already passed'],
			['future.der', 'a this-update in the future'],
			['sha1.der', 'a SHA-1 signature'],
			['try-later.der', 'a responder that cannot answer now'],
		])('ignores %s: %s (R8)', (name) => {
			expect(readOcspResponse(fixture(name), peer, issuer, NOW)).toBeUndefined();
		});

		it('ignores a response whose signature does not match its content (R8)', () => {
			const tampered = Buffer.from(fixture('good.der'));
			tampered[tampered.length - 5] ^= 0xff;
			expect(readOcspResponse(tampered, peer, issuer, NOW)).toBeUndefined();
			expect(readOcspResponse(Buffer.from('not der'), peer, issuer, NOW)).toBeUndefined();
		});

		it('keeps a response without a next update current for an hour only (R8)', () => {
			const thisUpdate = Date.UTC(2026, 11, 1);
			expect(readOcspResponse(fixture('no-next-update.der'), peer, issuer, thisUpdate + 30 * 60_000)).toEqual({
				status: 'good',
				until: thisUpdate + 60 * 60_000,
			});
			expect(readOcspResponse(fixture('no-next-update.der'), peer, issuer, thisUpdate + 2 * 60 * 60_000)).toBeUndefined();
		});
	});

	describe('asking the responder', () => {
		it('posts the request to the responder with a time-out, and reuses the answer until its next update (R7)', async () => {
			let now = NOW;
			const transport = answering(fixture('good.der'), fixture('future.der'));
			const checker = new OcspChecker({ transport, now: () => now });

			await expect(checker.status(peer, issuer)).resolves.toEqual({ status: 'good' });
			await expect(checker.status(peer, issuer)).resolves.toEqual({ status: 'good' });
			expect(transport).toHaveBeenCalledTimes(1);
			const [url, request, signal] = transport.mock.calls[0];
			expect(url).toBe('http://ocsp.test/');
			expect(request).toEqual(ocspRequest(peer, issuer));
			expect(signal).toBeInstanceOf(AbortSignal);

			// Past the first answer's next update, inside the second one's
			now = Date.UTC(2026, 11, 10, 1);
			await expect(checker.status(peer, issuer)).resolves.toEqual({ status: 'good' });
			expect(transport).toHaveBeenCalledTimes(2);
		});

		it('asks once for peers checked at the same time (R7)', async () => {
			const transport = answering(fixture('good.der'));
			const checker = new OcspChecker({ transport, now: () => NOW });

			await Promise.all([checker.status(peer, issuer), checker.status(peer, issuer)]);
			expect(transport).toHaveBeenCalledTimes(1);
		});

		it('gives up on a responder that does not answer in time (R7)', async () => {
			const transport: OcspTransport = (_url, _request, signal) =>
				new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
			const checker = new OcspChecker({ transport, timeoutMs: 20, now: () => NOW });

			await expect(checker.status(peer, issuer)).resolves.toEqual({ status: 'undetermined', why: 'unreachable' });
		});

		it('says why it cannot tell: no responder, an unknown certificate or an unusable answer (R10)', async () => {
			const unused = answering();
			await expect(new OcspChecker({ transport: unused, now: () => NOW }).status(peerWithoutResponder, issuer)).resolves.toEqual({
				status: 'undetermined',
				why: 'no-responder',
			});
			expect(unused).not.toHaveBeenCalled();

			await expect(new OcspChecker({ transport: answering(fixture('unknown.der')), now: () => NOW }).status(peer, issuer)).resolves.toEqual(
				{
					status: 'undetermined',
					why: 'unknown',
				},
			);
			await expect(
				new OcspChecker({ transport: answering(fixture('stranger.der')), now: () => NOW }).status(peer, issuer),
			).resolves.toEqual({
				status: 'undetermined',
				why: 'unusable-response',
			});
		});

		it('takes the response the peer stapled before asking the responder (R9)', async () => {
			const transport = answering(fixture('good.der'));
			const checker = new OcspChecker({ transport, now: () => NOW });

			await expect(checker.status(peer, issuer, fixture('revoked.der'))).resolves.toEqual({ status: 'revoked' });
			expect(transport).not.toHaveBeenCalled();
		});

		it('asks the responder when the stapled response is not usable (R9)', async () => {
			const transport = answering(fixture('good.der'));
			const checker = new OcspChecker({ transport, now: () => NOW });

			await expect(checker.status(peer, issuer, fixture('expired.der'))).resolves.toEqual({ status: 'good' });
			expect(transport).toHaveBeenCalledTimes(1);
		});
	});

	describe('deciding on the peer (R10)', () => {
		const check = (transport: OcspTransport, revocationList: boolean) =>
			new PeerRevocationCheck(new OcspChecker({ transport, now: () => NOW }), revocationList, silentLogger);

		it('accepts a peer whose certificate OCSP says is good (R10)', async () => {
			await expect(check(answering(fixture('good.der')), false).verdict(socketPresenting(peer, issuer))).resolves.toEqual({ accept: true });
		});

		it('refuses a peer whose certificate OCSP says was revoked, even with a revocation list (R10)', async () => {
			await expect(check(answering(fixture('revoked.der')), true).verdict(socketPresenting(peer, issuer))).resolves.toEqual({
				accept: false,
				detail: 'CERT_REVOKED',
			});
		});

		it('leaves the decision to the revocation list when OCSP cannot tell (R10)', async () => {
			const unreachable = () => answering(new Error('ECONNREFUSED'));
			await expect(check(unreachable(), true).verdict(socketPresenting(peer, issuer))).resolves.toEqual({ accept: true });
			await expect(check(answering(), true).verdict(socketPresenting(peerWithoutResponder, issuer))).resolves.toEqual({ accept: true });
			await expect(check(answering(fixture('unknown.der')), true).verdict(socketPresenting(peer, issuer))).resolves.toEqual({
				accept: true,
			});
		});

		it('refuses a peer when neither OCSP nor a revocation list can tell (R10)', async () => {
			await expect(check(answering(new Error('ECONNREFUSED')), false).verdict(socketPresenting(peer, issuer))).resolves.toEqual({
				accept: false,
				detail: 'REVOCATION_UNKNOWN',
			});
			await expect(check(answering(), false).verdict(socketPresenting(peerWithoutResponder, issuer))).resolves.toEqual({
				accept: false,
				detail: 'REVOCATION_UNKNOWN',
			});
		});

		it('does not ask about a certificate that is itself a trust anchor, nor one the handshake already refused (R7)', async () => {
			const transport = answering();
			await expect(check(transport, false).verdict(socketPresenting(issuer, issuer))).resolves.toEqual({ accept: true });
			await expect(check(transport, false).verdict(socketPresenting(peer, issuer, false))).resolves.toEqual({ accept: true });
			expect(transport).not.toHaveBeenCalled();
		});
	});
});
