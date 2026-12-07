import crypto, { X509Certificate } from 'node:crypto';

import { ASN1HEX, KJUR } from 'jsrsasign';

/** What OCSP says of a certificate; `undetermined` says why it could not tell (fmn-spiral-6 transport-security R10) */
export type OcspStatus =
	| { status: 'good' }
	| { status: 'revoked' }
	| { status: 'undetermined'; why: 'no-responder' | 'unreachable' | 'unknown' | 'unusable-response' };

/** Sends a DER OCSP request to a responder and resolves with its DER answer */
export type OcspTransport = (url: string, request: Buffer, signal: AbortSignal) => Promise<Buffer>;

export const OCSP_TIMEOUT_MS = 3000;

/** How far the responder's clock may run ahead of ours (R8) */
const CLOCK_SKEW_MS = 5 * 60_000;

/** How long a response that names no next update stays current (R8) */
const MAX_AGE_WITHOUT_NEXT_UPDATE_MS = 60 * 60_000;

const MAX_CACHED_ANSWERS = 1024;

const OCSP_SIGNING_PURPOSE = '1.3.6.1.5.5.7.3.9';

const SIGNATURE_DIGESTS: Record<string, string> = {
	SHA256withRSA: 'sha256',
	SHA384withRSA: 'sha384',
	SHA512withRSA: 'sha512',
	SHA256withECDSA: 'sha256',
	SHA384withECDSA: 'sha384',
	SHA512withECDSA: 'sha512',
};

type CertId = { alg: string; issname: string; isskey: string; sbjsn: string };

type ParsedResponse = {
	resstatus: number;
	restype?: string;
	array?: Array<{ certid: CertId; status: { status?: string }; thisupdate?: string; nextupdate?: string }>;
	alg?: string;
	sighex?: string;
	certs?: string[];
};

/** The parts of jsrsasign's OCSP support its published types leave out */
type OcspCodec = {
	OCSPParser: new () => { getOCSPResponse(hex: string): ParsedResponse };
	CertID: new () => { getParamByCerts(issuerPem: string, subjectPem: string, alg: string): CertId };
};

const codec = KJUR.asn1.ocsp as unknown as OcspCodec;

/** The usable answer a response gives about one certificate, and until when it may be reused */
type OcspAnswer = { status: 'good' | 'revoked' | 'unknown'; until: number };

/** The OCSP responders a certificate names, plain HTTP(S) only */
export function ocspResponderUrls(cert: X509Certificate): string[] {
	return (cert.infoAccess ?? '')
		.split('\n')
		.filter((line) => line.startsWith('OCSP - URI:'))
		.map((line) => line.slice('OCSP - URI:'.length).trim())
		.map((value) => (value.startsWith('"') ? (JSON.parse(value) as string) : value))
		.filter((url) => /^https?:\/\//i.test(url));
}

/** A DER OCSP request about `cert` */
export function ocspRequest(cert: X509Certificate, issuer: X509Certificate): Buffer {
	const hex = new KJUR.asn1.ocsp.OCSPRequest({
		reqList: [{ issuerCert: issuer.toString(), subjectCert: cert.toString() }],
	}).getEncodedHex();
	return Buffer.from(hex, 'hex');
}

const generalizedTime = (value: string | undefined): number | undefined => {
	const match = value && /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\.\d+)?Z$/.exec(value);
	if (!match) {
		return undefined;
	}
	const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
	return Date.UTC(year, month - 1, day, hour, minute, second);
};

const sameCertId = (found: CertId, expected: CertId): boolean =>
	found.issname.toLowerCase() === expected.issname.toLowerCase() &&
	found.isskey.toLowerCase() === expected.isskey.toLowerCase() &&
	found.sbjsn.toLowerCase().replace(/^0+/, '') === expected.sbjsn.toLowerCase().replace(/^0+/, '');

/** The keys allowed to sign a response about a certificate `issuer` issued: its own, or a responder it delegated OCSP signing to */
function authorizedSigners(issuer: X509Certificate, included: string[], now: number): crypto.KeyObject[] {
	const delegated = included.flatMap((hex) => {
		try {
			const responder = new X509Certificate(Buffer.from(hex, 'hex'));
			const current = Date.parse(responder.validFrom) <= now && now <= Date.parse(responder.validTo);
			const delegatedByIssuer =
				responder.checkIssued(issuer) && responder.verify(issuer.publicKey) && (responder.keyUsage ?? []).includes(OCSP_SIGNING_PURPOSE);
			return current && delegatedByIssuer ? [responder.publicKey] : [];
		} catch {
			return [];
		}
	});
	return [issuer.publicKey, ...delegated];
}

/** What a response says about `cert`, when it is a current answer signed by someone allowed to give it (R8) */
export function readOcspResponse(der: Buffer, cert: X509Certificate, issuer: X509Certificate, now: number): OcspAnswer | undefined {
	try {
		const hex = der.toString('hex');
		const parsed = new codec.OCSPParser().getOCSPResponse(hex);
		if (parsed.resstatus !== 0 || parsed.restype !== 'ocspBasic' || !parsed.alg || !parsed.sighex) {
			return undefined;
		}

		const digest = SIGNATURE_DIGESTS[parsed.alg];
		const basic = ASN1HEX.getTLVbyList(hex, 0, [1, 0, 1, 0]);
		const tbs = basic && ASN1HEX.getTLVbyList(basic, 0, [0]);
		if (!digest || !tbs) {
			return undefined;
		}
		const signature = Buffer.from(parsed.sighex, 'hex');
		const signed = authorizedSigners(issuer, parsed.certs ?? [], now).some((key) =>
			crypto.verify(digest, Buffer.from(tbs, 'hex'), key, signature),
		);
		if (!signed) {
			return undefined;
		}

		const expectedFor = new Map<string, CertId>();
		const single = (parsed.array ?? []).find(({ certid }) => {
			if (!expectedFor.has(certid.alg)) {
				expectedFor.set(certid.alg, new codec.CertID().getParamByCerts(issuer.toString(), cert.toString(), certid.alg));
			}
			return sameCertId(certid, expectedFor.get(certid.alg) as CertId);
		});
		const thisUpdate = generalizedTime(single?.thisupdate);
		if (!single || thisUpdate === undefined || thisUpdate > now + CLOCK_SKEW_MS) {
			return undefined;
		}
		const until = single.nextupdate ? generalizedTime(single.nextupdate) : thisUpdate + MAX_AGE_WITHOUT_NEXT_UPDATE_MS;
		if (until === undefined || until < now) {
			return undefined;
		}

		const { status } = single.status;
		return status === 'good' || status === 'revoked' ? { status, until } : { status: 'unknown', until };
	} catch {
		return undefined;
	}
}

const postToResponder: OcspTransport = async (url, request, signal) => {
	const response = await fetch(url, {
		method: 'POST',
		headers: { 'content-type': 'application/ocsp-request', 'accept': 'application/ocsp-response' },
		body: request,
		signal,
	});
	if (!response.ok) {
		throw new Error(`OCSP responder answered ${response.status}`);
	}
	return Buffer.from(await response.arrayBuffer());
};

/**
 * Learns whether peer certificates were revoked, from the response a peer stapled or from the responder each
 * certificate names, reusing an answer until its next update (fmn-spiral-6 transport-security R7 to R9).
 */
export class OcspChecker {
	private readonly answers = new Map<string, OcspAnswer>();

	private readonly asking = new Map<string, Promise<OcspStatus>>();

	private readonly transport: OcspTransport;

	private readonly timeoutMs: number;

	private readonly now: () => number;

	constructor(options: { transport?: OcspTransport; timeoutMs?: number; now?: () => number } = {}) {
		this.transport = options.transport ?? postToResponder;
		this.timeoutMs = options.timeoutMs ?? OCSP_TIMEOUT_MS;
		this.now = options.now ?? Date.now;
	}

	async status(cert: X509Certificate, issuer: X509Certificate, stapled?: Buffer): Promise<OcspStatus> {
		const key = `${issuer.fingerprint256}|${cert.serialNumber}`;
		const cached = this.answers.get(key);
		if (cached && cached.until >= this.now()) {
			return this.toStatus(cached);
		}

		const fromStaple = stapled?.length ? readOcspResponse(stapled, cert, issuer, this.now()) : undefined;
		if (fromStaple && fromStaple.status !== 'unknown') {
			return this.remember(key, fromStaple);
		}

		const pending = this.asking.get(key) ?? this.ask(key, cert, issuer).finally(() => this.asking.delete(key));
		this.asking.set(key, pending);
		return pending;
	}

	private async ask(key: string, cert: X509Certificate, issuer: X509Certificate): Promise<OcspStatus> {
		const urls = ocspResponderUrls(cert);
		if (!urls.length) {
			return { status: 'undetermined', why: 'no-responder' };
		}

		const request = ocspRequest(cert, issuer);
		let why: 'unreachable' | 'unknown' | 'unusable-response' = 'unreachable';
		for (const url of urls) {
			let der: Buffer;
			try {
				der = await this.transport(url, request, AbortSignal.timeout(this.timeoutMs));
			} catch {
				continue;
			}
			const answer = readOcspResponse(der, cert, issuer, this.now());
			if (answer?.status === 'good' || answer?.status === 'revoked') {
				return this.remember(key, answer);
			}
			why = answer ? 'unknown' : 'unusable-response';
		}
		return { status: 'undetermined', why };
	}

	private remember(key: string, answer: OcspAnswer): OcspStatus {
		this.answers.delete(key);
		this.answers.set(key, answer);
		if (this.answers.size > MAX_CACHED_ANSWERS) {
			this.answers.delete(this.answers.keys().next().value as string);
		}
		return this.toStatus(answer);
	}

	private toStatus(answer: OcspAnswer): OcspStatus {
		if (answer.status === 'unknown') {
			return { status: 'undetermined', why: 'unknown' };
		}
		return { status: answer.status };
	}
}
