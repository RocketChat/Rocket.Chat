import type { IMethodConnection, IUser } from '@rocket.chat/core-typings';
import { Ajv } from 'ajv';

export type LoginPassword = string | { digest: string; algorithm: 'sha-256' };

export type LoginUser = { id: string } | { username: string } | { email: string };

export type PasswordLoginOptions = { user: LoginUser; password: LoginPassword; code?: string };

type ResumeLoginOptions = { resume: string };

type TotpLoginOptions = { totp: { code: string; login: LoginOptions } };

type CasLoginOptions = { cas: { credentialToken: string } };

type LdapLoginOptions = { ldap: true; username: string | LoginUser; ldapPass: string; ldapOptions: Record<string, unknown> };

type SamlLoginOptions = { saml: true; credentialToken: string };

type IframeLoginOptions = { iframe: true; token: string };

type TokenLoginOptions = { loginToken: string };

type AppleLoginOptions = { identityToken: string; fullName?: { givenName?: string | null; familyName?: string | null } | null };

/**
 * The options of a `login` call, one shape per login handler.
 */
type LoginOptions =
	| PasswordLoginOptions
	| ResumeLoginOptions
	| TotpLoginOptions
	| CasLoginOptions
	| LdapLoginOptions
	| SamlLoginOptions
	| IframeLoginOptions
	| TokenLoginOptions
	| AppleLoginOptions;

type CreateUserOptions = { username?: string; email?: string; password?: LoginPassword; profile?: Record<string, unknown> };

type LoginMethodCall =
	| { methodName: 'login'; methodArguments: [options: LoginOptions] }
	| { methodName: 'createUser'; methodArguments: [options: CreateUserOptions] }
	| { methodName: 'resetPassword'; methodArguments: [token: string, newPassword: LoginPassword] }
	| { methodName: 'verifyEmail'; methodArguments: [token: string] };

type ILoginAttemptBase = LoginMethodCall & {
	type: string;
	connection: IMethodConnection;
	error?: unknown;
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
 * The options of a `login` call, or `undefined` for the other methods that log in.
 */
export const getLoginOptions = (login: ILoginAttempt): LoginOptions | undefined =>
	login.methodName === 'login' ? login.methodArguments[0] : undefined;

/**
 * The username typed in a password login, if that is how the user logged in.
 */
export const getLoginUsername = (login: ILoginAttempt): string | undefined => {
	const options = getLoginOptions(login);
	const user: unknown = options && 'user' in options ? options.user : undefined;
	const username = typeof user === 'object' && user !== null && 'username' in user ? user.username : undefined;
	return typeof username === 'string' ? username : undefined;
};

const passwordSchema = {
	oneOf: [
		{ type: 'string' },
		{
			type: 'object',
			properties: {
				digest: { type: 'string' },
				algorithm: { const: 'sha-256' },
			},
			required: ['digest', 'algorithm'],
		},
	],
} as const;

const userSchema = {
	type: 'object',
	properties: {
		id: { type: 'string' },
		username: { type: 'string' },
		email: { type: 'string' },
	},
	minProperties: 1,
	maxProperties: 1,
	additionalProperties: false,
} as const;

const loginOptionsSchema = {
	anyOf: [
		{
			type: 'object',
			properties: { user: userSchema, password: passwordSchema, code: { type: 'string' } },
			required: ['user', 'password'],
		},
		{
			type: 'object',
			properties: { resume: { type: 'string' } },
			required: ['resume'],
		},
		{
			type: 'object',
			properties: {
				totp: {
					type: 'object',
					properties: { code: { type: 'string' }, login: { $ref: '#/definitions/loginOptions' } },
					required: ['code', 'login'],
				},
			},
			required: ['totp'],
		},
		{
			type: 'object',
			properties: {
				cas: {
					type: 'object',
					properties: { credentialToken: { type: 'string' } },
					required: ['credentialToken'],
					additionalProperties: false,
				},
			},
			required: ['cas'],
		},
		{
			type: 'object',
			properties: {
				ldap: { const: true },
				username: { anyOf: [{ type: 'string' }, userSchema] },
				ldapPass: { type: 'string' },
				ldapOptions: { type: 'object' },
			},
			required: ['ldap', 'username', 'ldapPass', 'ldapOptions'],
		},
		{
			type: 'object',
			properties: { saml: { const: true }, credentialToken: { type: 'string' } },
			required: ['saml', 'credentialToken'],
		},
		{
			type: 'object',
			properties: { iframe: { const: true }, token: { type: 'string' } },
			required: ['iframe', 'token'],
		},
		{
			type: 'object',
			properties: { loginToken: { type: 'string' } },
			required: ['loginToken'],
		},
		{
			type: 'object',
			properties: {
				identityToken: { type: 'string' },
				fullName: {
					type: ['object', 'null'],
					properties: { givenName: { type: ['string', 'null'] }, familyName: { type: ['string', 'null'] } },
				},
			},
			required: ['identityToken'],
		},
	],
} as const;

const createUserOptionsSchema = {
	type: 'object',
	properties: {
		username: { type: 'string' },
		email: { type: 'string' },
		password: passwordSchema,
		profile: { type: 'object' },
	},
} as const;

const loginAttemptSchema = {
	type: 'object',
	definitions: { loginOptions: loginOptionsSchema },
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
			if: { properties: { methodName: { const: 'login' } } },
			then: {
				properties: {
					methodArguments: { type: 'array', items: [{ $ref: '#/definitions/loginOptions' }], minItems: 1, additionalItems: false },
				},
			},
		},
		{
			if: { properties: { methodName: { const: 'createUser' } } },
			then: {
				properties: { methodArguments: { type: 'array', items: [createUserOptionsSchema], minItems: 1, additionalItems: false } },
			},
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
	],
} as const;

const ajv = new Ajv({ coerceTypes: false });
export const isLoginAttempt = ajv.compile<ILoginAttempt>(loginAttemptSchema);
