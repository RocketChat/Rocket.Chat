import { ClientSafeError, isClientSafeError } from '@rocket.chat/core-services';

import type { ErrorHandler } from './loginHooks.js';
import { passwordLoginHandler } from './passwordHandler.js';
import { resumeLoginHandler } from './resumeHandler.js';

export type LoginHandlerResult = {
	type?: string | null;
	userId?: string;
	error?: unknown;
	options?: Record<string, unknown>;
	stampedLoginToken?: { token: string; when: Date | number };
};

export type LoginHandlerContext = { onError: ErrorHandler; loginExpirationInDays: number | undefined };

export type LoginHandler = (
	this: unknown,
	options: Record<string, any>,
	context: LoginHandlerContext,
) => LoginHandlerResult | undefined | Promise<LoginHandlerResult | undefined>;

/**
 * A login a handler refused.
 */
export class LoginCancelledError extends ClientSafeError {
	constructor(reason: string) {
		// Meteor's LoginCancelledError.numericError
		super(0x8acdc2f, reason);
	}
}

const handlers: { name: string; handler: LoginHandler }[] = [];

export const registerLoginHandler = (name: string, handler: LoginHandler): void => void handlers.push({ name, handler });

const findHandlerResult = async (
	invocation: unknown,
	options: Record<string, any>,
	context: LoginHandlerContext,
): Promise<LoginHandlerResult> => {
	for (const { name, handler } of handlers) {
		let result: LoginHandlerResult | undefined;
		try {
			result = await handler.call(invocation, options, context);
		} catch (error) {
			result = { error };
		}

		if (result) {
			result.type ||= name;
			return result;
		}

		if (result !== undefined) {
			throw new ClientSafeError(400, 'A login handler should return a result or undefined');
		}
	}

	return { type: null, error: new ClientSafeError(400, 'Unrecognized options for login request') };
};

/**
 * Asks each login handler in turn to log in with the options, and answers with the first result, never disclosing whether the user exists.
 */
export const runLoginHandlers = async (
	invocation: unknown,
	options: Record<string, any>,
	context: LoginHandlerContext,
): Promise<LoginHandlerResult> => {
	const result = await findHandlerResult(invocation, options, context);
	if (isClientSafeError(result.error)) {
		result.error = new ClientSafeError(401, 'User not found');
	}
	return result;
};

registerLoginHandler('resume', resumeLoginHandler);
registerLoginHandler('password', passwordLoginHandler);
