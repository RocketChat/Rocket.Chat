import type { ClientSafeError } from '@rocket.chat/core-services';
import type { IMethodConnection, IUser } from '@rocket.chat/core-typings';
import Ajv from 'ajv';

type LoginPassword = string | { digest: string; algorithm: string };

interface ILoginOptions {
	user?: { id?: string; username?: string; email?: string };
	password?: LoginPassword;
	resume?: string;

	cas?: boolean | { credentialToken: string };

	totp?: {
		code: string;
		login?: Record<string, unknown>;
	};
}

/**
 * The arguments of each Meteor method that runs a login attempt: `login` and `createUser`
 * take an options object, the email-token methods take the token itself.
 */
type LoginMethodCall =
	| { methodName: 'resetPassword'; methodArguments: [token: string, newPassword: LoginPassword] }
	| { methodName: 'verifyEmail'; methodArguments: [token: string] }
	| { methodName: 'login' | 'createUser'; methodArguments: [options: ILoginOptions] };

type ILoginAttemptBase = LoginMethodCall & {
	type: string;
	connection: IMethodConnection;
	error?: ClientSafeError;
};

type IAllowedLoginAttempt = ILoginAttemptBase & {
	allowed: true;
	user: IUser;
};

type IRejectedLoginAttempt = ILoginAttemptBase & {
	allowed: false;
	user?: IUser;
};

export type ILoginAttempt = IAllowedLoginAttempt | IRejectedLoginAttempt;

/**
 * The options the client sent to log in, or `undefined` for the email-token methods, which send none.
 */
export const getLoginOptions = (login: ILoginAttempt): ILoginOptions | undefined => {
	if (login.methodName === 'resetPassword' || login.methodName === 'verifyEmail') {
		return undefined;
	}
	return login.methodArguments[0];
};

const passwordSchema = {
	oneOf: [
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
} as const;

const methodArgumentSchema = {
	type: 'object',
	properties: {
		user: {
			type: 'object',
			properties: {
				id: { type: 'string', nullable: true },
				username: { type: 'string', nullable: true },
				email: { type: 'string', nullable: true },
			},
			additionalProperties: false,
			nullable: true,
		},
		password: { oneOf: [{ type: 'null' }, ...passwordSchema.oneOf] },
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
} as const;

const loginAttemptSchema = {
	type: 'object',
	properties: {
		type: { type: 'string' },
		allowed: { type: 'boolean' },
		methodName: { enum: ['login', 'createUser', 'resetPassword', 'verifyEmail'] },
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
	allOf: [
		{
			if: { properties: { allowed: { const: true } } },
			then: { required: ['user'] },
		},
		{
			if: { properties: { methodName: { const: 'resetPassword' } } },
			then: {
				properties: {
					methodArguments: { type: 'array', items: [{ type: 'string' }, passwordSchema], minItems: 2, additionalItems: false },
				},
			},
		},
		{
			if: { properties: { methodName: { const: 'verifyEmail' } } },
			then: { properties: { methodArguments: { type: 'array', items: [{ type: 'string' }], minItems: 1, additionalItems: false } } },
		},
		{
			if: { properties: { methodName: { enum: ['login', 'createUser'] } } },
			then: { properties: { methodArguments: { type: 'array', items: methodArgumentSchema, minItems: 1 } } },
		},
	],
} as const;

const ajv = new Ajv({ coerceTypes: false });
export const isLoginAttempt = ajv.compile<ILoginAttempt>(loginAttemptSchema);
