import { LoginCodes } from '@rocket.chat/models';
import { ajv, validateBadRequestErrorResponse, validateUnauthorizedErrorResponse } from '@rocket.chat/rest-typings';
import type { JSONSchemaType } from 'ajv';

import { issueLoginToken } from '../../lib/auth/issueLoginToken';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';

const loginCodeRedeemResponse = ajv.compile<{ loginToken: string; userId: string }>({
	type: 'object',
	properties: {
		loginToken: { type: 'string' },
		userId: { type: 'string' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['loginToken', 'userId', 'success'],
	additionalProperties: false,
});

type LoginCodeRedeemParams = { code: string };

const LoginCodeRedeemSchema: JSONSchemaType<LoginCodeRedeemParams> = {
	type: 'object',
	properties: {
		code: { type: 'string', minLength: 64, maxLength: 64 },
	},
	required: ['code'],
	additionalProperties: false,
};

const isLoginCodeRedeemParamsPOST = ajv.compile<LoginCodeRedeemParams>(LoginCodeRedeemSchema);

const loginCodeEndpoints = API.v1.post(
	'loginCode.redeem',
	{
		summary: 'Redeem Login Code',
		tags: ['Authentication'],
		description: `Redeems a one-time OAuth login code and returns the \`loginToken\` and \`userId\`. Use these values as the \`X-Auth-Token\` and \`X-User-Id\` headers in authenticated requests.

This endpoint does not require authentication. Each code is single-use, expires after 60 seconds, and is limited to 10 redemption requests per minute per caller.

### Changelog
| Version | Description |
| ------- | ----------- |
| 8.7.0   | Added       |`,
		examples: {
			body: {
				'Redeem login code': {
					value: {
						code: '4f1d2c3b4a5968778695a4b3c2d1e0f1123456789abcdef00fedcba987654321',
					},
				},
			},
			response: {
				200: {
					'Redemption successful': {
						value: {
							loginToken: '9HqLlyZOugoStsXCUfD_0YdwnNnunAJF8V47U3QHXSq',
							userId: 'aobEdbYhXfu5hkeqG',
							success: true,
						},
					},
				},
				400: {
					'Invalid request': {
						value: {
							success: false,
							error: 'must NOT have fewer than 64 characters [error-invalid-params]',
							errorType: 'error-invalid-params',
						},
					},
					'Invalid or expired code': {
						value: {
							success: false,
							error: 'error-invalid-code',
						},
					},
				},
			},
		},
		authRequired: false,
		body: isLoginCodeRedeemParamsPOST,
		rateLimiterOptions: { intervalTimeInMS: 60000, numRequestsAllowed: 10 },
		response: {
			200: loginCodeRedeemResponse,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
		},
	},
	async function action() {
		const { code } = this.bodyParams;

		const loginCode = await LoginCodes.findOneNotExpiredByCodeAndDelete(code);

		if (!loginCode) {
			return API.v1.failure('error-invalid-code');
		}

		const { userId } = loginCode;

		const stampedToken = await issueLoginToken(userId);

		return API.v1.success({
			loginToken: stampedToken.token,
			userId,
		});
	},
);

type LoginCodeEndpoints = ExtractRoutesFromAPI<typeof loginCodeEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LoginCodeEndpoints {}
}
