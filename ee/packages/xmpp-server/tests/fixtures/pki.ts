import crypto from 'node:crypto';

import jsrsasign from 'jsrsasign';

/** A test authority, server or responder: its certificate and the key that signs with it */
export type Party = { cert: string; key: string };

type Asn1Object = { getPEM(): string; tohex(): string };

/** The parts of jsrsasign's builders the fixtures use; its published types predate them */
type Builders = {
	x509: {
		Certificate: new (params: Record<string, unknown>) => Asn1Object;
		CRL: new (params: Record<string, unknown>) => Asn1Object;
	};
	ocsp: { OCSPResponse: new (params: Record<string, unknown>) => Asn1Object };
};

const { x509, ocsp } = jsrsasign.KJUR.asn1 as unknown as Builders;

const NOT_BEFORE = '260101000000Z';
const NOT_AFTER = '360101000000Z';

export const newKeyPair = (): { key: string; publicKey: string } => {
	const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
	return {
		key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
		publicKey: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
	};
};

const subjectOf = (cert: string): string => `/${new crypto.X509Certificate(cert).subject.split('\n').join('/')}`;

/** A self-signed certificate authority */
export function authority(name: string, serial = 1): Party {
	const { key, publicKey } = newKeyPair();
	const cert = new x509.Certificate({
		version: 3,
		serial: { int: serial },
		issuer: { str: `/CN=${name}` },
		subject: { str: `/CN=${name}` },
		notbefore: NOT_BEFORE,
		notafter: NOT_AFTER,
		sbjpubkey: publicKey,
		ext: [
			{ extname: 'basicConstraints', cA: true, critical: true },
			{ extname: 'keyUsage', critical: true, names: ['keyCertSign', 'cRLSign', 'digitalSignature'] },
		],
		sigalg: 'SHA256withECDSA',
		cakey: key,
	}).getPEM();
	return { cert, key };
}

/** A server certificate for `domain`, naming `ocspUrl` as its responder when given */
export function serverCertificate(issuer: Party, params: { domain: string; serial: number; ocspUrl?: string }): Party {
	const { key, publicKey } = newKeyPair();
	const cert = new x509.Certificate({
		version: 3,
		serial: { int: params.serial },
		issuer: { str: subjectOf(issuer.cert) },
		subject: { str: `/CN=${params.domain}` },
		notbefore: NOT_BEFORE,
		notafter: NOT_AFTER,
		sbjpubkey: publicKey,
		ext: [
			{ extname: 'subjectAltName', array: [{ dns: params.domain }] },
			{ extname: 'extKeyUsage', array: [{ name: 'serverAuth' }, { name: 'clientAuth' }] },
			...(params.ocspUrl ? [{ extname: 'authorityInfoAccess', array: [{ ocsp: params.ocspUrl }] }] : []),
		],
		sigalg: 'SHA256withECDSA',
		cakey: issuer.key,
	}).getPEM();
	return { cert, key };
}

/** A certificate `issuer` delegates OCSP signing to, or a look-alike without the OCSP signing purpose */
export function responderCertificate(issuer: Party, params: { serial: number; ocspSigning?: boolean }): Party {
	const { key, publicKey } = newKeyPair();
	const cert = new x509.Certificate({
		version: 3,
		serial: { int: params.serial },
		issuer: { str: subjectOf(issuer.cert) },
		subject: { str: `/CN=OCSP responder ${params.serial}` },
		notbefore: NOT_BEFORE,
		notafter: NOT_AFTER,
		sbjpubkey: publicKey,
		ext: [{ extname: 'extKeyUsage', array: [{ name: params.ocspSigning === false ? 'serverAuth' : 'ocspSigning' }] }],
		sigalg: 'SHA256withECDSA',
		cakey: issuer.key,
	}).getPEM();
	return { cert, key };
}

/** A revocation list `issuer` signs, revoking `revoked` serials */
export function revocationList(issuer: Party, revoked: number[] = []): string {
	return new x509.CRL({
		version: 2,
		sigalg: 'SHA256withECDSA',
		issuer: { str: subjectOf(issuer.cert) },
		thisupdate: '261201000000Z',
		nextupdate: '351201000000Z',
		...(revoked.length && { revcert: revoked.map((serial) => ({ sn: { int: serial }, date: '261201000000Z' })) }),
		cakey: issuer.key,
	}).getPEM();
}

export type OcspResponseParams = {
	/** The authority that issued the certificate the response is about */
	issuer: Party;
	/** The certificate the response is about */
	subject: string;
	/** Who signs the response; the issuer when left out */
	signer?: Party;
	status: 'good' | 'revoked' | 'unknown';
	/** GeneralizedTime, e.g. `20261201000000Z` */
	thisUpdate: string;
	nextUpdate?: string;
	sigalg?: string;
	/** A response status other than successful, e.g. 3 for tryLater */
	responseStatus?: number;
};

/** A DER OCSP response, as a responder would answer or a peer would staple */
export function ocspResponse(params: OcspResponseParams): Buffer {
	if (params.responseStatus) {
		return Buffer.from(new ocsp.OCSPResponse({ resstatus: params.responseStatus }).tohex(), 'hex');
	}
	const signer = params.signer ?? params.issuer;
	const hex = new ocsp.OCSPResponse({
		resstatus: 0,
		restype: 'ocspBasic',
		respid: { name: signer.cert },
		prodat: params.thisUpdate,
		array: [
			{
				certid: { alg: 'sha1', issuerCert: params.issuer.cert, subjectCert: params.subject },
				status: params.status === 'revoked' ? { status: 'revoked', time: params.thisUpdate } : { status: params.status },
				thisupdate: params.thisUpdate,
				...(params.nextUpdate && { nextupdate: params.nextUpdate }),
			},
		],
		...(signer !== params.issuer && { certs: [signer.cert] }),
		sigalg: params.sigalg ?? 'SHA256withECDSA',
		reskey: signer.key,
	}).tohex();
	return Buffer.from(hex, 'hex');
}
