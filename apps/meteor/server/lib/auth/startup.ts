import { User, ClientSafeError } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import { getLoginExpirationInDays } from '@rocket.chat/tools';
import { Accounts } from 'meteor/accounts-base';

import { isLoginAttempt } from './ILoginAttempt';
import { sendEnrollmentEmail, sendResetPasswordEmail, sendVerificationEmail } from './accountEmails';
import { validateLoginAttempt } from './validateLoginAttempt';
import { settings } from '../../settings';
import { getMaxLoginTokens } from '../getMaxLoginTokens';
import { getBaseUserFields } from '../utils/functions/getBaseUserFields';

Accounts.config({
	forbidClientAccountCreation: true,
});
/**
 * Accounts calls `_initServerPublications` and holds the `_defaultPublishFields`, without Object.assign its not possible
 * to extend the projection
 *
 * the idea is to send all required fields to the client during login
 * we tried `defaultFieldsSelector` , but it changes all Meteor.userAsync projections which is undesirable
 *
 *
 * we are removing the status here because meteor send 'offline'
 */
Object.assign((Accounts as any)._defaultPublishFields.projection, (({ status, ...rest }) => rest)(getBaseUserFields(true)));

settings.watch('Accounts_LoginExpiration', (value) => {
	(Accounts as any)._options.loginExpirationInDays = getLoginExpirationInDays(value as number);
});

// accounts-password still calls these from its own methods
(Accounts as any).sendResetPasswordEmail = sendResetPasswordEmail;
(Accounts as any).sendVerificationEmail = sendVerificationEmail;
(Accounts as any).sendEnrollmentEmail = sendEnrollmentEmail;

Accounts.validateLoginAttempt(async (raw: unknown) => {
	if (!isLoginAttempt(raw)) {
		throw new ClientSafeError('error-invalid-login-attempt', 'Invalid login attempt', {
			function: 'Accounts.validateLoginAttempt',
		});
	}

	return validateLoginAttempt(raw);
});

Accounts.onLogin(async ({ user }: { user: IUser }) => {
	if (!user?.services?.resume?.loginTokens || !user._id) {
		return;
	}

	if (user.services.resume.loginTokens.length < getMaxLoginTokens()) {
		return;
	}

	await User.ensureLoginTokensLimit(user._id);
});
