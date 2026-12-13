import type { IMeApiUser } from '@rocket.chat/core-typings';

import { ajv } from './Ajv';

type Password = string | { hashed: string };

type EmailLogin = { email: string };
type UsernameLogin = { username: string };
type UserLogin = { user: UsernameLogin | EmailLogin | string };

export type LoginProps = (EmailLogin | UsernameLogin | UserLogin) & { code?: string; password?: Password };
export type LoginRequest = LoginProps | Record<string, unknown>;

export type AuthLoginResponse = {
	success: true;
	status: 'success';
	data: { userId: string; authToken: string; me: IMeApiUser };
};

export type AuthLogoutResponse = {
	success: true;
	status: 'success';
	data: { message: string };
};

export type AuthEndpoints = {
	'/v1/login': {
		POST: (params: LoginRequest) => AuthLoginResponse;
	};

	'/v1/logout': {
		POST: (params?: never) => AuthLogoutResponse;
		GET: (params?: never) => AuthLogoutResponse;
	};
};

const loginPropsSchema = {
	type: 'object',
	properties: {
		user: { type: 'object', nullable: true },
		username: { type: 'string', nullable: true },
		password: {
			oneOf: [
				{ type: 'string', nullable: true },
				{ type: 'object', nullable: true },
			],
		},
		email: { type: 'string', nullable: true },
		code: { type: 'string', nullable: true },
	},
	required: [],
	additionalProperties: false,
};

export const isLoginProps = ajv.compile(loginPropsSchema);
