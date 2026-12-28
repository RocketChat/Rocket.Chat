import { lookup as dnsLookup } from 'node:dns';
import type { LookupAddress, LookupOptions } from 'node:dns';
import { request } from 'node:https';
import { BlockList, isIP } from 'node:net';
import type { Readable } from 'node:stream';

/**
 * Addresses no other homeserver's service may sit on: this host, its private networks, link-local and unique-local
 * ranges, and the unspecified and reserved ones.
 */
const nonPublicAddresses = (() => {
	const list = new BlockList();
	list.addSubnet('0.0.0.0', 8, 'ipv4');
	list.addSubnet('10.0.0.0', 8, 'ipv4');
	list.addSubnet('100.64.0.0', 10, 'ipv4');
	list.addSubnet('127.0.0.0', 8, 'ipv4');
	list.addSubnet('169.254.0.0', 16, 'ipv4');
	list.addSubnet('172.16.0.0', 12, 'ipv4');
	list.addSubnet('192.0.0.0', 24, 'ipv4');
	list.addSubnet('192.168.0.0', 16, 'ipv4');
	list.addSubnet('198.18.0.0', 15, 'ipv4');
	list.addSubnet('224.0.0.0', 3, 'ipv4');
	list.addAddress('::', 'ipv6');
	list.addAddress('::1', 'ipv6');
	list.addSubnet('fc00::', 7, 'ipv6');
	list.addSubnet('fe80::', 10, 'ipv6');
	list.addSubnet('ff00::', 8, 'ipv6');
	return list;
})();

const IPV4_MAPPED = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i;

export const isPublicAddress = (address: string): boolean => {
	const mapped = IPV4_MAPPED.exec(address);
	if (mapped) {
		return isPublicAddress(mapped[1]);
	}
	const family = isIP(address);
	if (family === 0) {
		return false;
	}
	return !nonPublicAddresses.check(address, family === 4 ? 'ipv4' : 'ipv6');
};

/** For local development only, where every homeserver sits on a private network. */
export const allowsPrivateTokenServices = (): boolean => process.env.MATRIXRTC_ALLOW_PRIVATE_TOKEN_SERVICES === 'true';

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

/**
 * Resolves a host and refuses it unless every address it resolves to is public, then hands the connection the
 * address it checked, so a second resolution cannot point it elsewhere.
 */
export const checkedLookup = (hostname: string, options: LookupOptions, callback: LookupCallback): void => {
	dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
		if (err) {
			callback(err, '');
			return;
		}
		if (!allowsPrivateTokenServices()) {
			const refused = addresses.find(({ address }) => !isPublicAddress(address));
			if (refused) {
				callback(
					Object.assign(new Error(`Refusing ${hostname}: it resolves to ${refused.address}, which is not public`), { code: 'EREFUSED' }),
					'',
				);
				return;
			}
		}
		if (options.all) {
			callback(null, addresses);
			return;
		}
		const [first] = addresses;
		callback(null, first.address, first.family);
	});
};

export class BodyTooLargeError extends Error {
	constructor(url: string, maxBytes: number) {
		super(`${url} answered with more than ${maxBytes} bytes`);
		this.name = 'BodyTooLargeError';
	}
}

/** Reads a body up to `maxBytes`, and stops reading as soon as it is larger. */
export const readBoundedBody = (stream: Readable, maxBytes: number, url: string): Promise<Buffer> =>
	new Promise((resolve, reject) => {
		const chunks: Buffer[] = [];
		let size = 0;
		stream.on('data', (chunk: Buffer) => {
			size += chunk.byteLength;
			if (size > maxBytes) {
				stream.destroy();
				reject(new BodyTooLargeError(url, maxBytes));
				return;
			}
			chunks.push(chunk);
		});
		let ended = false;
		stream.on('end', () => {
			ended = true;
			resolve(Buffer.concat(chunks));
		});
		stream.on('error', reject);
		stream.on('close', () => ended || reject(new Error(`${url} closed before its answer was complete`)));
	});

/** `location` is where a redirect points, so a caller that may follow it can, through this same function. */
export type OutboundAnswer = { status: number; body: unknown; location?: string };

/**
 * A JSON request to another homeserver's service, over HTTPS only, to public addresses only, never following a
 * redirect: what it answers is returned whatever its status, with a body that is not JSON read as undefined.
 */
export const requestJson = (
	url: string,
	{ method, body, maxBytes, timeoutMs }: { method: 'GET' | 'POST'; body?: unknown; maxBytes: number; timeoutMs: number },
): Promise<OutboundAnswer> =>
	new Promise((resolve, reject) => {
		const target = new URL(url);
		if (target.protocol !== 'https:') {
			reject(new Error(`Refusing ${url}: it is not served over HTTPS`));
			return;
		}
		// An address written in the URL is connected to without being looked up, so it is checked here.
		const literal = target.hostname.replace(/^\[(.*)\]$/, '$1');
		if (isIP(literal) && !isPublicAddress(literal) && !allowsPrivateTokenServices()) {
			reject(new Error(`Refusing ${url}: ${literal} is not a public address`));
			return;
		}

		const payload = body === undefined ? undefined : JSON.stringify(body);
		const req = request(
			target,
			{
				method,
				lookup: checkedLookup,
				signal: AbortSignal.timeout(timeoutMs),
				headers: {
					Accept: 'application/json',
					...(payload !== undefined && { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }),
				},
			},
			(res) => {
				readBoundedBody(res, maxBytes, url)
					.then((raw) => {
						let parsed: unknown;
						try {
							parsed = raw.length ? JSON.parse(raw.toString('utf8')) : undefined;
						} catch {
							parsed = undefined;
						}
						const status = res.statusCode ?? 0;
						const { location } = res.headers;
						// A redirect target that is not a URL fails the request, as an unreadable answer would.
						resolve({
							status,
							body: parsed,
							...(status >= 300 && status < 400 && location && { location: new URL(location, target).href }),
						});
					})
					.catch(reject);
			},
		);
		req.on('error', reject);
		req.end(payload);
	});
