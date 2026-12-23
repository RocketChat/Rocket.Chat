import { isRecord } from '@rocket.chat/tools';
import { Ajv } from 'ajv';

import type { PasswordLoginOptions } from './ILoginAttempt.js';

export class LoginValidationError extends Error {}

// Meteor's check counted string lengths in UTF-16 code units: without the u flag, a pattern's [\s\S] matches one unit, where maxLength would count a surrogate pair as one character
const ajv = new Ajv({ unicodeRegExp: false });

const lengthInCodeUnits = (min: number, max: number) => ({ type: 'string', pattern: `^[\\s\\S]{${min},${max}}$` }) as const;

const nonEmptyString = { type: 'string', minLength: 1 } as const;

const passwordSchema = {
	oneOf: [
		lengthInCodeUnits(0, 256),
		{
			type: 'object',
			properties: { digest: lengthInCodeUnits(64, 64), algorithm: { const: 'sha-256' } },
			required: ['digest', 'algorithm'],
			additionalProperties: false,
		},
	],
} as const;

const passwordLoginOptionsSchema = {
	type: 'object',
	properties: {
		user: {
			type: 'object',
			properties: { id: nonEmptyString, username: nonEmptyString, email: nonEmptyString },
			minProperties: 1,
			maxProperties: 1,
			additionalProperties: false,
		},
		password: passwordSchema,
		code: nonEmptyString,
	},
	required: ['user', 'password'],
	additionalProperties: false,
} as const;

const validatePasswordLoginOptions = ajv.compile<PasswordLoginOptions>(passwordLoginOptionsSchema);

export function isLoginMethodOptions(value: unknown): asserts value is Record<string, unknown> {
	if (!isRecord(value)) {
		throw new LoginValidationError('Expected a plain object');
	}
}

export function isPasswordLoginOptions(value: unknown): asserts value is PasswordLoginOptions {
	isLoginMethodOptions(value);
	if (!validatePasswordLoginOptions(value)) {
		throw new LoginValidationError(ajv.errorsText(validatePasswordLoginOptions.errors));
	}
}

export function isResumeToken(value: unknown): asserts value is string {
	if (typeof value !== 'string') {
		throw new LoginValidationError('Expected a string');
	}
}
