import { handleLogin } from '../../lib/2fa/overrideLoginMethod';
import { callLoginMethod, registerLoginWithMethod } from '../accounts';

const loginWithLDAP = (username: string | { username: string } | { email: string } | { id: string }, ldapPass: string) =>
	callLoginMethod({
		ldap: true,
		username,
		ldapPass,
		ldapOptions: {},
	});

const loginWithLDAPAndTOTP = (
	username: string | { username: string } | { email: string } | { id: string },
	ldapPass: string,
	code: string,
) => {
	const loginRequest = {
		ldap: true,
		username,
		ldapPass,
		ldapOptions: {},
	};

	return callLoginMethod({
		totp: {
			login: loginRequest,
			code,
		},
	});
};

registerLoginWithMethod('loginWithLDAP', handleLogin(loginWithLDAP, loginWithLDAPAndTOTP));
