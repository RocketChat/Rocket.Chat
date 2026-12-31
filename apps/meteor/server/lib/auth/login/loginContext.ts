import type { LoginContext } from '@rocket.chat/accounts';
import { Logger } from '@rocket.chat/logger';

import { settings } from '../../../settings';
import { reportException } from '../../error-handler/reportException';
import { connectionTokens } from '../../realtime/sessions';

const logger = new Logger('LoginHooks');

/**
 * Logs an exception of the login pipeline and reports it like any other server exception.
 */
export const onError = (message: string, error: unknown): void => {
	logger.error({ msg: message, err: error });
	reportException(message, error);
};

export const getLoginContext = (): LoginContext => ({
	onError,
	loginExpirationInDays: settings.get<number>('Accounts_LoginExpiration'),
	connectionTokens,
});
