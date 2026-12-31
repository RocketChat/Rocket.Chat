import http from 'node:http';
import https from 'node:https';
import type { Readable } from 'node:stream';

import { Logger } from '@rocket.chat/logger';
import { censorUrl } from '@rocket.chat/tools';
import { HttpProxyAgent } from 'http-proxy-agent';
import { HttpsProxyAgent } from 'https-proxy-agent';
import fetch, { FetchError, Headers as NodeFetchHeaders, Response } from 'node-fetch';
import { getProxyForUrl } from 'proxy-from-env';

import { checkForSsrfWithIp, parseSsrfAllowlist } from './checkForSsrf';
import { MAX_REDIRECTS, redirectStatus } from './constants';
import { buildPinnedUrl, checkDirectIp, extractHostname } from './helpers';
import { parseRequestOptions } from './parsers';
import type { ExtendedFetchOptions } from './types';

const logger = new Logger('ExternalRequest');

function getFetchAgent<U extends string>(
	url: U,
	allowSelfSignedCerts?: boolean,
	originalHostname?: string,
): http.Agent | https.Agent | null | HttpsProxyAgent<U> | HttpProxyAgent<U> {
	const isHttps = url.startsWith('https');

	const proxy = getProxyForUrl(url);
	if (proxy) {
		const AgentFn = isHttps ? HttpsProxyAgent : HttpProxyAgent;
		return new AgentFn(proxy);
	}

	if (!isHttps) {
		return new http.Agent();
	}

	const agentOptions: https.AgentOptions = {};

	if (originalHostname) {
		// Node rejects an IP address as the TLS server name (DEP0123)
		if (!checkDirectIp(originalHostname)) {
			agentOptions.servername = originalHostname;
		}
		agentOptions.rejectUnauthorized = true;
	} else if (allowSelfSignedCerts) {
		// For self-signed certificates, do not disable certificate validation.
		// Instead, fall back to the default HTTPS agent behavior (full validation).
		return null;
	} else {
		return null;
	}

	return new https.Agent(agentOptions);
}

async function getFetchAgentWithValidation<U extends string>(
	url: U,
	allowSelfSignedCerts?: boolean,
	ignoreSsrfValidation?: boolean,
	allowList?: string | string[],
	privateRequest = false,
): Promise<{
	agent: http.Agent | https.Agent | null | HttpsProxyAgent<U> | HttpProxyAgent<U>;
	pinnedUrl: string;
	originalHostname?: string;
	resolvedIp?: string;
}> {
	let pinnedUrl: string = url;
	let originalHostname: string | undefined;
	let resolvedIp: string | undefined;

	if (!ignoreSsrfValidation) {
		const ssrfResult = await checkForSsrfWithIp(url, allowList);
		if (!ssrfResult.allowed) {
			logger.error({ msg: 'SSRF validation failed for URL', url: privateRequest ? undefined : censorUrl(url) });
			throw new Error('error-ssrf-validation-failed');
		}

		resolvedIp = ssrfResult.resolvedIp;
		const extractedHostname = extractHostname(url);

		if (extractedHostname) {
			originalHostname = extractedHostname;

			if (!checkDirectIp(extractedHostname)) {
				pinnedUrl = buildPinnedUrl(url, resolvedIp);
			}
		}
	} else if (!privateRequest) {
		logger.debug({ msg: 'Request not using SSRF validation', url: censorUrl(pinnedUrl) });
	}

	return { agent: getFetchAgent(pinnedUrl, allowSelfSignedCerts, originalHostname), pinnedUrl, originalHostname, resolvedIp };
}

function followRedirect(response: fetch.Response, redirectCount = 0) {
	const location = response.headers.get('location');

	if (!location) {
		logger.error({ msg: 'Malformed redirect response', status: response.status });
		throw new Error('redirect-response-location-header-missing');
	}

	if (redirectCount === MAX_REDIRECTS) {
		logger.error({ msg: 'Redirect count reached the maximum amount of redirects allowed', MAX_REDIRECTS, status: response.status });
		throw new Error('error-too-many-redirects');
	}

	logger.debug({ msg: 'Following redirect', redirectCount, location: censorUrl(location), status: response.status });
	return location;
}

export async function serverFetch(input: string, options?: ExtendedFetchOptions, allowSelfSignedCerts?: boolean): Promise<Response> {
	return dispatch(input, options, allowSelfSignedCerts);
}

class BoundedFetchError extends Error {}

/** A single deadline owns validation, transport and body consumption. Never follow redirects. */
export async function serverFetchBounded(input: string, options: ExtendedFetchOptions, limit: number, allowSelfSignedCerts?: boolean) {
	if (!Number.isSafeInteger(limit) || limit <= 0) {
		throw new Error('invalid-response-limit');
	}
	const { timeout = 20000 } = options;
	if (!Number.isInteger(timeout) || timeout < 1 || timeout > 2_147_483_647) {
		throw new Error('invalid-response-timeout');
	}

	const controller = new AbortController();
	const expires = performance.now() + timeout;
	const checkDeadline = () => {
		if (controller.signal.aborted || performance.now() >= expires) {
			throw new BoundedFetchError('response-deadline');
		}
	};
	let stream: Readable | undefined;
	const consume = async () => {
		const response = await dispatch(input, options, allowSelfSignedCerts, { controller, checkDeadline });
		stream = response.body as Readable;
		try {
			checkDeadline();
			const body = await readBounded(response, stream, limit, checkDeadline);
			checkDeadline();
			return { response, body };
		} finally {
			stream.destroy();
		}
	};

	let timer: ReturnType<typeof setTimeout> | undefined;
	const deadline = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new BoundedFetchError('response-deadline')), timeout);
	});
	try {
		return await Promise.race([consume(), deadline]);
	} catch (error) {
		throw error instanceof BoundedFetchError ? error : new Error('bounded-fetch-failed');
	} finally {
		clearTimeout(timer);
		// With node-fetch v2, destroying the body alone does not close the socket.
		controller.abort();
		stream?.destroy();
	}
}

async function readBounded(response: Response, stream: Readable, limit: number, checkDeadline: () => void): Promise<Buffer> {
	if (response.status >= 300 && response.status < 400) {
		throw new BoundedFetchError('response-redirect-refused');
	}
	const encoding = response.headers.get('content-encoding');
	const transfer = response.headers.get('transfer-encoding');
	if (
		(encoding !== null && encoding.trim().toLowerCase() !== 'identity') ||
		(transfer !== null && transfer.trim().toLowerCase() !== 'chunked')
	) {
		throw new BoundedFetchError('response-encoding-refused');
	}

	// Copy into bounded blocks; do not retain a backing allocation or object per tiny chunk.
	const blocks: Buffer[] = [];
	let block = Buffer.alloc(0);
	let offset = 0;
	let size = 0;
	for await (const chunk of stream) {
		checkDeadline();
		if (!Buffer.isBuffer(chunk) || chunk.length > limit - size) {
			throw new BoundedFetchError('response-too-large');
		}
		let source = 0;
		while (source < chunk.length) {
			if (offset === block.length) {
				block = Buffer.alloc(Math.min(limit - size, 64 * 1024));
				blocks.push(block);
				offset = 0;
			}
			const copied = chunk.copy(block, offset, source);
			source += copied;
			offset += copied;
			size += copied;
		}
	}
	return Buffer.concat(blocks, size);
}

async function dispatch(
	input: string,
	options?: ExtendedFetchOptions,
	allowSelfSignedCerts?: boolean,
	bounded?: { controller: AbortController; checkDeadline: () => void },
): Promise<Response> {
	let currentUrl = input;
	let controller = bounded?.controller ?? new AbortController();
	const timeoutId = bounded ? undefined : setTimeout(() => controller.abort(), options?.timeout ?? 20000);

	try {
		for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
			const { agent, pinnedUrl, originalHostname, resolvedIp } = await getFetchAgentWithValidation(
				currentUrl,
				allowSelfSignedCerts,
				options?.ignoreSsrfValidation,
				options?.allowList,
				Boolean(bounded),
			);

			const params = new URLSearchParams(options?.params);
			const url = new URL(pinnedUrl);

			if (redirectCount === 0 && params.toString()) {
				params.forEach((value, key) => {
					if (value) {
						url.searchParams.append(key, value);
					}
				});
			}

			const parsedOptions = parseRequestOptions(options) || {};
			const existingHeaders = parsedOptions.headers || {};
			const headers: Record<string, string> = {};

			if (existingHeaders && typeof existingHeaders === 'object') {
				if (existingHeaders instanceof Headers || existingHeaders instanceof NodeFetchHeaders) {
					existingHeaders.forEach((value, key) => {
						headers[key] = value;
					});
				} else if (Array.isArray(existingHeaders)) {
					existingHeaders.forEach(([key, value]) => {
						headers[key] = Array.isArray(value) ? value.join(', ') : value;
					});
				} else {
					Object.assign(headers, existingHeaders);
				}
			}

			if (originalHostname && resolvedIp) {
				if (!checkDirectIp(originalHostname)) {
					try {
						const originalUrl = new URL(currentUrl);
						headers.Host = originalUrl.port ? `${originalHostname}:${originalUrl.port}` : originalHostname;
					} catch {
						headers.Host = originalHostname;
					}
				}
			}

			if (bounded) {
				for (const name of Object.keys(headers)) {
					if (name.toLowerCase() === 'accept-encoding') {
						delete headers[name];
					}
				}
				headers['Accept-Encoding'] = 'identity';
			}

			bounded?.checkDeadline();
			const response = await fetch(url.toString(), {
				signal: controller.signal,
				...parsedOptions,
				...(bounded && { compress: false, signal: bounded.controller.signal, timeout: 0 }),
				redirect: 'manual',
				headers,
				...(agent ? { agent } : {}),
			});

			if (bounded) {
				return response;
			}

			if (!redirectStatus.has(response.status)) {
				// node-fetch v2 only closes the socket through the abort signal, so destroying the body alone leaves it open
				(response.body as Readable).once('close', controller.abort.bind(controller));
				return response;
			}

			controller.abort();
			controller = new AbortController();

			currentUrl = new URL(followRedirect(response, redirectCount), currentUrl).toString();
		}
	} finally {
		clearTimeout(timeoutId);
	}

	throw new Error('error-processing-request');
}

export { FetchError, Response };
export type { ExtendedFetchOptions };
export { parseSsrfAllowlist };
