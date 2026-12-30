import { isRecord } from '@rocket.chat/tools';
import * as z from 'zod';

import type { PasswordLoginOptions } from './ILoginAttempt.js';
import type { Password } from './password.js';

const loginValidationErrorBrand = Symbol.for('@rocket.chat/accounts/LoginValidationError');

export class LoginValidationError extends Error {
	public constructor(message?: string) {
		super(message);
		this.name = 'LoginValidationError';
		Object.defineProperty(this, loginValidationErrorBrand, { value: true });
	}
}

export const isLoginValidationError = (error: unknown): error is LoginValidationError =>
	typeof error === 'object' && error !== null && (error as Record<symbol, unknown>)[loginValidationErrorBrand] === true;

const nonEmptyString = z.string().min(1);

const passwordSchema = z.union([
	z.string().max(256),
	z.strictObject({ digest: z.string().length(64), algorithm: z.literal('sha-256') }),
]) satisfies z.ZodType<Password>;

const forgotPasswordOptionsSchema = z.strictObject({ email: z.string() });

const passwordLoginOptionsSchema = z.strictObject({
	user: z.union([
		z.strictObject({ id: nonEmptyString }),
		z.strictObject({ username: nonEmptyString }),
		z.strictObject({ email: nonEmptyString }),
	]),
	password: passwordSchema,
	code: nonEmptyString.optional(),
}) satisfies z.ZodType<PasswordLoginOptions>;

export function isLoginMethodOptions(value: unknown): asserts value is Record<string, unknown> {
	if (!isRecord(value)) {
		throw new LoginValidationError('Expected a plain object');
	}
}

const assertSchema = (schema: z.ZodType, value: unknown): void => {
	const { error } = schema.safeParse(value);
	if (error) {
		throw new LoginValidationError(z.prettifyError(error));
	}
};

export function isPasswordLoginOptions(value: unknown): asserts value is PasswordLoginOptions {
	isLoginMethodOptions(value);
	assertSchema(passwordLoginOptionsSchema, value);
}

export function isPassword(value: unknown): asserts value is Password {
	assertSchema(passwordSchema, value);
}

export function isForgotPasswordOptions(value: unknown): asserts value is { email: string } {
	assertSchema(forgotPasswordOptionsSchema, value);
}

export function isToken(value: unknown): asserts value is string {
	if (typeof value !== 'string') {
		throw new LoginValidationError('Expected a string');
	}
}
