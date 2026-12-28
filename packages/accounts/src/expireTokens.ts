import { Users } from '@rocket.chat/models';
import { convertFromDaysToMilliseconds } from '@rocket.chat/tools';

import { expireLoginTokens } from './expireLoginTokens.js';
import type { ErrorHandler } from './loginHooks.js';
import { PASSWORD_ENROLL_TOKEN_LIFETIME_MS, PASSWORD_RESET_TOKEN_LIFETIME_MS } from './passwordMethods.js';

const EMAIL_VERIFICATION_TOKEN_LIFETIME_MS = convertFromDaysToMilliseconds(3);
const EXPIRY_INTERVAL_MS = 10 * 60 * 1000;

const ago = (ms: number) => new Date(Date.now() - ms);

/**
 * Removes expired login, password and email verification tokens every 10 minutes, each kind even when another fails.
 */
export const startTokenExpiry = (onError: ErrorHandler): void => {
	const steps = [
		expireLoginTokens,
		() => Users.unsetPasswordResetTokensOlderThan(ago(PASSWORD_RESET_TOKEN_LIFETIME_MS)),
		() => Users.unsetPasswordEnrollTokensOlderThan(ago(PASSWORD_ENROLL_TOKEN_LIFETIME_MS)),
		() => Users.removeEmailVerificationTokensOlderThan(ago(EMAIL_VERIFICATION_TOKEN_LIFETIME_MS)),
	];

	setInterval(async () => {
		for (const expire of steps) {
			try {
				await expire();
			} catch (error) {
				onError('Exception while expiring tokens', error);
			}
		}
	}, EXPIRY_INTERVAL_MS).unref();
};
