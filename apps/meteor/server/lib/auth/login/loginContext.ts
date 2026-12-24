import type { LoginHandlerContext } from '@rocket.chat/accounts';
import { Logger } from '@rocket.chat/logger';

import { settings } from '../../../settings';
import { reportException } from '../../error-handler/reportException';

const logger = new Logger('LoginHooks');

/**
 * Logs an exception of the login pipeline and reports it like any other server exception.
 */
export const onError = (message: string, error: unknown): void => {
	logger.error({ msg: message, err: error });
	reportException(message, error);
};

export const getLoginContext = (): LoginHandlerContext => ({
	onError,
	loginExpirationInDays: settings.get<number>('Accounts_LoginExpiration'),
});
