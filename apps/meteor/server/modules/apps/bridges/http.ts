import type { IAppServerOrchestrator } from '@rocket.chat/apps';
import type { IHttpResponse } from '@rocket.chat/apps-engine/definition/accessors';
import type { IHttpBridgeRequestInfo } from '@rocket.chat/apps/dist/server/bridges/HttpBridge';
import { HttpBridge } from '@rocket.chat/apps/dist/server/bridges/HttpBridge';
import { serverFetch as fetch, serverFetchBounded, type ExtendedFetchOptions } from '@rocket.chat/server-fetch';
import { censorUrl } from '@rocket.chat/tools';

import { settings } from '../../../settings';

const isGetOrHead = (method: string): boolean => ['GET', 'HEAD'].includes(method.toUpperCase());

// Previously, there was no timeout for HTTP requests.
// We're setting the default timeout now to 3 minutes as it
// seems to be a good balance
const DEFAULT_TIMEOUT = 3 * 60 * 1000;

export class AppHttpBridge extends HttpBridge {
	constructor(private readonly orch: IAppServerOrchestrator) {
		super();
	}

	protected async call(info: IHttpBridgeRequestInfo): Promise<IHttpResponse> {
		// begin comptability with old HTTP.call API
		const url = new URL(info.url);

		const { request, method } = info;

		const { headers = {} } = request;

		let { content } = request;

		if (!content && typeof request.data === 'object') {
			content = request.data;
		}

		if (request.auth) {
			if (request.auth.indexOf(':') < 0) {
				throw new Error('auth option should be of the form "username:password"');
			}

			const base64 = Buffer.from(request.auth, 'ascii').toString('base64');
			headers.Authorization = `Basic ${base64}`;
		}

		let paramsForBody;

		if (content || isGetOrHead(method)) {
			if (request.params) {
				Object.keys(request.params).forEach((key) => {
					if (request.params?.[key]) {
						url.searchParams.append(key, request.params?.[key]);
					}
				});
			}
		} else {
			paramsForBody = request.params;
		}

		if (paramsForBody) {
			const data = new URLSearchParams();
			Object.entries(paramsForBody).forEach(([key, value]) => {
				data.append(key, value);
			});
			content = data.toString();
			headers['Content-Type'] = 'application/x-www-form-urlencoded';
		}

		if (isGetOrHead(method)) {
			content = undefined;
		}

		const timeout = request.timeout || DEFAULT_TIMEOUT;

		// end comptability with old HTTP.call API

		if (request.maxResponseBytes === undefined && request.redirect === undefined) {
			this.orch.debugLog({ msg: `The App ${info.appId} is requesting from the outter webs:`, info: { ...info, url: censorUrl(info.url) } });
		} else if (
			request.maxResponseBytes === undefined ||
			(request.redirect !== undefined && request.redirect !== 'error') ||
			(request.timeout !== undefined && (!Number.isInteger(request.timeout) || request.timeout < 1 || request.timeout > 2_147_483_647))
		) {
			throw new Error('invalid-bounded-request');
		}

		const shouldIgnoreSsrf = request.ssrfValidation !== true;
		const fetchOptions: ExtendedFetchOptions = {
			method,
			body: content,
			headers,
			timeout,
			...(shouldIgnoreSsrf
				? { ignoreSsrfValidation: true }
				: { ignoreSsrfValidation: false, allowList: settings.get<string>('SSRF_Allowlist') }),
		};

		const allowSelfSignedCerts =
			(Object.hasOwn(request, 'strictSSL') && !request.strictSSL) ||
			(Object.hasOwn(request, 'rejectUnauthorized') && request.rejectUnauthorized);

		const { response, body } =
			request.maxResponseBytes === undefined
				? await fetch(url.href, fetchOptions, allowSelfSignedCerts).then(async (response) => ({
						response,
						body: Buffer.from(await response.arrayBuffer()),
					}))
				: await serverFetchBounded(url.href, fetchOptions, request.maxResponseBytes, allowSelfSignedCerts);

		const result: IHttpResponse = {
			url: info.url,
			method: info.method,
			statusCode: response.status,
			headers: Object.fromEntries(response.headers),
		};

		if (request.encoding === null) {
			/**
			 * The property `content` is not appropriately typed in the
			 * Apps-engine definition, and we can't simply change it there
			 * as it would be a breaking change. Thus, we're left with this
			 * type assertion.
			 */
			result.content = body as any;
		} else {
			result.content = body.toString(request.encoding as BufferEncoding);
			result.data = ((): any => {
				const contentType = (response.headers.get('content-type') || '').split(';')[0];
				if (!['application/json', 'text/javascript', 'application/javascript', 'application/x-javascript'].includes(contentType)) {
					return null;
				}

				try {
					return JSON.parse(result.content);
				} catch {
					return null;
				}
			})();
		}

		return result;
	}
}
