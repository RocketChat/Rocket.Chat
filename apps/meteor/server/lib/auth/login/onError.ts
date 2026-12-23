import { Logger } from '@rocket.chat/logger';

import { reportException } from '../../error-handler/reportException';

const logger = new Logger('LoginHooks');

/**
 * Logs an exception of the login pipeline and reports it like any other server exception.
 */
export const onError = (message: string, error: unknown): void => {
	logger.error({ msg: message, err: error });
	reportException(message, error);
};
