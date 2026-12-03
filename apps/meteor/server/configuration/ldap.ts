import { LDAP } from '@rocket.chat/core-services';
import { Accounts } from 'meteor/accounts-base';

import type { ILoginAttempt } from '../lib/auth/ILoginAttempt';
import { callbacks } from '../lib/callbacks';
import { warnUnlicensedAuthService } from '../lib/premiumAuthDeprecation';
import type { ICachedSettings } from '../settings/CachedSettings';

export async function configureLDAP(settings: ICachedSettings): Promise<void> {
	// Register ldap login handler
	Accounts.registerLoginHandler('ldap', async (loginRequest: Record<string, any>) => {
		if (!loginRequest.ldap || !loginRequest.ldapOptions) {
			return undefined;
		}

		warnUnlicensedAuthService('LDAP', 'ldap-enterprise');

		return LDAP.loginRequest(loginRequest.username, loginRequest.ldapPass);
	});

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
}
