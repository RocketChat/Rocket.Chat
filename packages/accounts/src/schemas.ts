import { isRecord } from '@rocket.chat/tools';
import * as z from 'zod';

import type { PasswordLoginOptions } from './ILoginAttempt.js';

export class LoginValidationError extends Error {}

const nonEmptyString = z.string().min(1);

const passwordLoginOptionsSchema = z.strictObject({
	user: z.union([
		z.strictObject({ id: nonEmptyString }),
		z.strictObject({ username: nonEmptyString }),
		z.strictObject({ email: nonEmptyString }),
	]),
	password: z.union([z.string().max(256), z.strictObject({ digest: z.string().length(64), algorithm: z.literal('sha-256') })]),
	code: nonEmptyString.optional(),
}) satisfies z.ZodType<PasswordLoginOptions>;

export function isLoginMethodOptions(value: unknown): asserts value is Record<string, unknown> {
	if (!isRecord(value)) {
		throw new LoginValidationError('Expected a plain object');
	}
}

export function isPasswordLoginOptions(value: unknown): asserts value is PasswordLoginOptions {
	isLoginMethodOptions(value);
	const { error } = passwordLoginOptionsSchema.safeParse(value);
	if (error) {
		throw new LoginValidationError(z.prettifyError(error));
	}
}

export function isResumeToken(value: unknown): asserts value is string {
	if (typeof value !== 'string') {
		throw new LoginValidationError('Expected a string');
	}
}
