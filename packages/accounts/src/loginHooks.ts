import { ClientSafeError } from '@rocket.chat/core-services';
import type { DistributiveOmit, IMethodConnection, IUser } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';
import EJSON from 'ejson';

import type { ILoginAttempt } from './ILoginAttempt.js';

export type Attempt = DistributiveOmit<ILoginAttempt, 'connection'>;

type AttemptCallback = (attempt: ILoginAttempt) => unknown;

type LogoutCallback = (info: { user?: IUser; connection: IMethodConnection }) => unknown;

export type ErrorHandler = (message: string, error: unknown) => void;

const validators: AttemptCallback[] = [];
const loginCallbacks: AttemptCallback[] = [];
const loginFailureCallbacks: AttemptCallback[] = [];
const logoutCallbacks: LogoutCallback[] = [];

export const loginHooks = {
	validateLoginAttempt: (callback: AttemptCallback) => void validators.push(callback),
	onLogin: (callback: AttemptCallback) => void loginCallbacks.push(callback),
	onLoginFailure: (callback: AttemptCallback) => void loginFailureCallbacks.push(callback),
	onLogout: (callback: LogoutCallback) => void logoutCallbacks.push(callback),
};

const withConnection = (connection: IMethodConnection, attempt: Attempt): ILoginAttempt =>
	({
		...EJSON.clone({ ...attempt, methodArguments: [] }),
		methodArguments: structuredClone(attempt.methodArguments),
		connection,
	}) as ILoginAttempt;

const runCatchingErrors = async (name: string, run: () => unknown, onError: ErrorHandler): Promise<void> => {
	try {
		await run();
	} catch (error) {
		onError(`Exception in ${name} callback`, error);
	}
};

/**
 * Runs every validator on the attempt, rejecting it when one throws or returns a falsy value.
 */
export const validateLogin = async (connection: IMethodConnection, attempt: Attempt): Promise<void> => {
	for (const validator of validators) {
		try {
			if (!(await validator(withConnection(connection, attempt)))) {
				attempt.allowed = false;
				attempt.error ||= new ClientSafeError(403, 'Login forbidden');
			}
		} catch (error) {
			attempt.allowed = false;
			attempt.error = error;
		}
	}
};

const runAttemptCallbacks = async (
	name: string,
	callbacks: AttemptCallback[],
	connection: IMethodConnection,
	attempt: Attempt,
	onError: ErrorHandler,
): Promise<void> => {
	for (const callback of callbacks) {
		await runCatchingErrors(name, () => callback(withConnection(connection, attempt)), onError);
	}
};

export const runOnLogin = (connection: IMethodConnection, attempt: Attempt, onError: ErrorHandler): Promise<void> =>
	runAttemptCallbacks('onLogin', loginCallbacks, connection, attempt, onError);

export const runOnLoginFailure = (connection: IMethodConnection, attempt: Attempt, onError: ErrorHandler): Promise<void> =>
	runAttemptCallbacks('onLoginFailure', loginFailureCallbacks, connection, attempt, onError);

/**
 * Tells the logout callbacks who logged out, without waiting for them.
 */
export const runOnLogout = async (
	{ connection, userId }: { connection: IMethodConnection; userId?: string | null },
	onError: ErrorHandler,
): Promise<void> => {
	if (!logoutCallbacks.length) {
		return;
	}
	const user = userId ? ((await Users.findOneById(userId)) ?? undefined) : undefined;
	for (const callback of logoutCallbacks) {
		void runCatchingErrors('onLogout', () => callback({ user, connection }), onError);
	}
};
