import type { ILoginAttempt, LoginHandler } from '@rocket.chat/accounts';
import { registerLoginHandler } from '@rocket.chat/accounts';
import { LDAP } from '@rocket.chat/core-services';
import { License } from '@rocket.chat/license';

import { callbacks } from '../../../server/lib/callbacks';
import { settings } from '../../../server/settings';

// Register ldap login handler
export const ldapLoginHandler: LoginHandler = async (options) => {
	if (!options.ldap || !options.ldapOptions) {
		return undefined;
	}

	// `LDAP_Enable` is only forced to `false` after the async settings update runs, so this check
	// covers logins during startup and right after a license is removed
	if (!License.hasModule('ldap-enterprise')) {
		return undefined;
	}

	return LDAP.loginRequest(options.username, options.ldapPass);
};

registerLoginHandler('ldap', ldapLoginHandler);

// Prevent password logins by LDAP users when LDAP is enabled
let ldapEnabled: boolean;
settings.watch('LDAP_Enable', (value) => {
	if (ldapEnabled === value) {
		return;
	}
	ldapEnabled = value as boolean;

	if (!value) {
		return callbacks.remove('beforeValidateLogin', 'validateLdapLoginFallback');
	}

	callbacks.add(
		'beforeValidateLogin',
		(login: ILoginAttempt) => {
			if (!login.allowed) {
				return login;
			}

			// The fallback setting should only block password logins, so users that have other login services can continue using them
			if (login.type !== 'password') {
				return login;
			}

			// LDAP users can still login locally when login fallback is enabled
			if (login.user.services?.ldap?.id && !(settings.get<boolean>('LDAP_Login_Fallback') ?? false)) {
				return { ...login, allowed: false as const };
			}

			return login;
		},
		callbacks.priority.MEDIUM,
		'validateLdapLoginFallback',
	);
});
