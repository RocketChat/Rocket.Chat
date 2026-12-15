/**
 * Writes the fixed certificates and OCSP responses the OCSP unit tests read (fmn-spiral-6 transport-security R7 to R10).
 * Run from the package: `node --import tsx tests/fixtures/ocsp/generate.ts`. Every run makes new keys, so commit all files together.
 */
import fs from 'node:fs';
import path from 'node:path';

import { authority, ocspResponse, responderCertificate, serverCertificate } from '../pki';
import type { OcspResponseParams } from '../pki';

const THIS_UPDATE = '20261201000000Z';
const NEXT_UPDATE = '20261208000000Z';

const ca = authority('OCSP Test CA');
const stranger = authority('Stranger CA');
const peer = serverCertificate(ca, { domain: 'b.localhost', serial: 16, ocspUrl: 'http://ocsp.test/' });
const peerWithoutResponder = serverCertificate(ca, { domain: 'b.localhost', serial: 17 });
const otherPeer = serverCertificate(ca, { domain: 'c.localhost', serial: 18, ocspUrl: 'http://ocsp.test/' });
const responder = responderCertificate(ca, { serial: 32 });
const lookAlike = responderCertificate(ca, { serial: 33, ocspSigning: false });

const about = (params: Partial<OcspResponseParams>): Buffer =>
	ocspResponse({ issuer: ca, subject: peer.cert, status: 'good', thisUpdate: THIS_UPDATE, nextUpdate: NEXT_UPDATE, ...params });

const files: Record<string, string | Buffer> = {
	'ca.cert.pem': ca.cert,
	'peer.cert.pem': peer.cert,
	'peer-without-responder.cert.pem': peerWithoutResponder.cert,
	'good.der': about({}),
	'revoked.der': about({ status: 'revoked' }),
	'unknown.der': about({ status: 'unknown' }),
	'delegated-good.der': about({ signer: responder }),
	'delegated-revoked.der': about({ signer: responder, status: 'revoked' }),
	'look-alike-responder.der': about({ signer: lookAlike }),
	'stranger.der': about({ signer: stranger }),
	'other-certificate.der': about({ subject: otherPeer.cert }),
	'expired.der': about({ nextUpdate: '20261201120000Z' }),
	'future.der': about({ thisUpdate: '20261210000000Z', nextUpdate: '20261217000000Z' }),
	'no-next-update.der': about({ nextUpdate: undefined }),
	'sha1.der': about({ sigalg: 'SHA1withECDSA' }),
	'try-later.der': about({ responseStatus: 3 }),
};

for (const [name, content] of Object.entries(files)) {
	fs.writeFileSync(path.join(__dirname, name), content);
}
