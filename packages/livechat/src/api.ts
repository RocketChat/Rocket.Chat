import { RestClientError } from '@rocket.chat/api-client';
import { LivechatClientImpl } from '@rocket.chat/ddp-client';
import { parse } from 'query-string';

const host =
	window.SERVER_URL ?? parse(window.location.search).serverUrl ?? (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : null);
const firstHost: string | null | undefined = Array.isArray(host) ? host[0] : host;
export const useSsl = Boolean(firstHost?.match(/^https:/));

export const Livechat = LivechatClientImpl.create(host.replace(/^http/, 'ws'));

// Hands a failed request to its caller with the body already read, next to the response it came in.
Livechat.rest.use(async function (request, next) {
	try {
		return await next(...request);
	} catch (error) {
		if (error instanceof Response) {
			throw new RestClientError(error, await error.clone().json());
		}

		throw error;
	}
});
