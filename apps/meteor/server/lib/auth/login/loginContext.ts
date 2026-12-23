import type { LoginHandlerContext } from '@rocket.chat/accounts';

import { settings } from '../../../settings';
import { onError } from './onError';

export const getLoginContext = (): LoginHandlerContext => ({
	onError,
	loginExpirationInDays: settings.get<number>('Accounts_LoginExpiration'),
});
