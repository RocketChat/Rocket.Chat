import type { ClientSafeError } from '@rocket.chat/core-services';
import type { IMethodConnection, IUser } from '@rocket.chat/core-typings';
import Ajv from 'ajv';

export interface IMethodArgument {
	user?: { username?: string; email?: string };
	password?: string | { digest: string; algorithm: string };
	resume?: string;

	cas?: boolean | { credentialToken: string };

	totp?: {
		code: string;
		login?: Record<string, unknown>;
	};
}

interface ILoginAttemptBase {
	type: string;
	methodName: string;
	methodArguments: (IMethodArgument | string)[];
	connection: IMethodConnection;
	error?: ClientSafeError;
}

interface IAllowedLoginAttempt extends ILoginAttemptBase {
	allowed: true;
	user: IUser;
}

interface IRejectedLoginAttempt extends ILoginAttemptBase {
	allowed: false;
	user?: IUser;
}

export type ILoginAttempt = IAllowedLoginAttempt | IRejectedLoginAttempt;

/**
 * The options the client sent to log in, or `undefined` for token flows such as
 * `resetPassword` and `verifyEmail`, whose arguments are plain strings.
 */
export const getLoginOptions = (login: ILoginAttempt): IMethodArgument | undefined => {
	const [options] = login.methodArguments;
	return typeof options === 'object' ? options : undefined;
};

const methodArgumentSchema = {
	type: 'object',
	properties: {
		user: {
			type: 'object',
			properties: {
				username: { type: 'string', nullable: true },
				email: { type: 'string', nullable: true },
			},
			additionalProperties: false,
			nullable: true,
		},
		password: {
			oneOf: [
				{ type: 'null' },
				{ type: 'string' },
				{
					type: 'object',
					properties: {
						digest: { type: 'string' },
						algorithm: { type: 'string' },
					},
					required: ['digest', 'algorithm'],
				},
			],
		},
		resume: { type: 'string', nullable: true },
		cas: {
			oneOf: [
				{ type: 'null' },
				{ type: 'boolean' },
				{
					type: 'object',
					properties: {
						credentialToken: { type: 'string' },
					},
					required: ['credentialToken'],
					additionalProperties: false,
				},
			],
		},
		totp: {
			type: 'object',
			properties: {
				code: { type: 'string' },
				login: { type: 'object' },
			},
			required: ['code'],
			nullable: true,
		},
	},
	additionalProperties: true,
};

const loginAttemptSchema = {
	type: 'object',
	properties: {
		type: { type: 'string' },
		allowed: { type: 'boolean' },
		methodName: { type: 'string' },
		methodArguments: {
			type: 'array',
			items: { anyOf: [{ type: 'string' }, methodArgumentSchema] },
			minItems: 1,
		},
		connection: {
			type: 'object',
			properties: {
				clientAddress: { type: 'string' },
			},
			required: ['clientAddress'],
		},
	},
	required: ['type', 'allowed', 'methodName', 'methodArguments', 'connection'],
	additionalProperties: true,
	if: { properties: { allowed: { const: true } } },
	then: { required: ['user'] },
} as const;

const ajv = new Ajv({ coerceTypes: false });
export const isLoginAttempt = ajv.compile<ILoginAttempt>(loginAttemptSchema);
