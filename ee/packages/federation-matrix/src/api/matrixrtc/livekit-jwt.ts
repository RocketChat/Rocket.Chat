import type { TypedOptions } from '@rocket.chat/http-router';
import { Router } from '@rocket.chat/http-router';
import { ajv } from '@rocket.chat/rest-typings';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';

import { MATRIXRTC_TOKEN_SERVICE_PATH, grantServiceToken, grantSfuGetToken } from '../../matrixrtc/tokens/service';
import { isFederationEnabledMiddleware } from '../middlewares/isFederationEnabled';
import { isLicenseEnabledMiddleware } from '../middlewares/isLicenseEnabled';
import { answerTokenRequest, readTokenRequestBody, tokenEndpointResponses } from './answer';

const isSfuResponseProps = ajv.compile<{ url: string; jwt: string }>({
	type: 'object',
	properties: { url: { type: 'string' }, jwt: { type: 'string' } },
	required: ['url', 'jwt'],
});

const TOKEN_REQUEST_MAX_BYTES = 1024 * 1024;

const isHealthResponseProps = ajv.compile<Record<string, never>>({ type: 'object' });

/**
 * The lk-jwt-service contract, for the members of other homeservers whose membership names this server's token
 * service: Element Call, or another Rocket.Chat in compatibility mode.
 */
export const getMatrixRTCTokenServiceRoutes = () => {
	const options = {
		response: tokenEndpointResponses(isSfuResponseProps),
		tags: ['MatrixRTC'],
		license: ['federation'],
	} satisfies TypedOptions;

	return (
		new Router(MATRIXRTC_TOKEN_SERVICE_PATH)
			// Element Call asks from the browser, from its own origin.
			.use(
				cors({
					origin: '*',
					allowMethods: ['POST', 'OPTIONS'],
					allowHeaders: ['Accept', 'Content-Type', 'Content-Length', 'Accept-Encoding', 'X-CSRF-Token'],
				}),
			)
			.use(isFederationEnabledMiddleware)
			.use(isLicenseEnabledMiddleware)
			// Read before any credential is checked, so held to lk-jwt-service's own limit.
			.use(
				bodyLimit({
					maxSize: TOKEN_REQUEST_MAX_BYTES,
					onError: (c) => c.json({ errcode: 'M_TOO_LARGE', error: 'Request body too large' }, 413),
				}),
			)
			.post('/get_token', options, async (c) => answerTokenRequest(async () => grantServiceToken(await readTokenRequestBody(c))))
			.post('/sfu/get', options, async (c) => answerTokenRequest(async () => grantSfuGetToken(await readTokenRequestBody(c))))
			.get('/healthz', { response: { 200: isHealthResponseProps }, tags: ['MatrixRTC'], license: ['federation'] }, async () => ({
				statusCode: 200,
				body: {},
			}))
	);
};
