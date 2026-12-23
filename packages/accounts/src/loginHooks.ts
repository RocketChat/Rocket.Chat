import { ClientSafeError } from '@rocket.chat/core-services';
import type { DistributiveOmit, IMethodConnection, IUser } from '@rocket.chat/core-typings';
import { Logger } from '@rocket.chat/logger';
import { Users } from '@rocket.chat/models';
import EJSON from 'ejson';

import type { ILoginAttempt } from './ILoginAttempt.js';

export type Attempt = DistributiveOmit<ILoginAttempt, 'connection'>;

type AttemptCallback = (attempt: ILoginAttempt) => unknown;

type LogoutCallback = (info: { user?: IUser; connection: IMethodConnection }) => unknown;

type ErrorReporter = (message: string, error: unknown) => void;

const logger = new Logger('LoginHooks');

let reportException: ErrorReporter = () => undefined;

/**
 * Sends the errors login callbacks throw to the app's exception reporting as well as the log.
 */
export const setLoginHookErrorReporter = (reporter: ErrorReporter): void => {
	reportException = reporter;
};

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

const withConnection = (connection: IMethodConnection, attempt: Attempt): ILoginAttempt => ({ ...EJSON.clone(attempt), connection });

const runReportingErrors = async (name: string, run: () => unknown): Promise<void> => {
	try {
		await run();
	} catch (error) {
		logger.error({ msg: `Exception in ${name} callback`, err: error });
		reportException(`Exception in ${name} callback`, error);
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
			attempt.error = error as ClientSafeError;
		}
	}
};

const runAttemptCallbacks = async (
	name: string,
	callbacks: AttemptCallback[],
	connection: IMethodConnection,
	attempt: Attempt,
): Promise<void> => {
	for (const callback of callbacks) {
		await runReportingErrors(name, () => callback(withConnection(connection, attempt)));
	}
};

export const runOnLogin = (connection: IMethodConnection, attempt: Attempt): Promise<void> =>
	runAttemptCallbacks('onLogin', loginCallbacks, connection, attempt);

export const runOnLoginFailure = (connection: IMethodConnection, attempt: Attempt): Promise<void> =>
	runAttemptCallbacks('onLoginFailure', loginFailureCallbacks, connection, attempt);

/**
 * Tells the logout callbacks who logged out, without waiting for them.
 */
export const runOnLogout = async (connection: IMethodConnection, userId?: string | null, user?: IUser): Promise<void> => {
	if (!logoutCallbacks.length) {
		return;
	}
	if (!user && userId) {
		user = (await Users.findOneById(userId)) ?? undefined;
	}
	for (const callback of logoutCallbacks) {
		void runReportingErrors('onLogout', () => callback({ user, connection }));
	}
};
