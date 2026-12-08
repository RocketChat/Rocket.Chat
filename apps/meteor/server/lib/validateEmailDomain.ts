import dns from 'node:dns';
import util from 'node:util';

import { ClientSafeError } from '@rocket.chat/core-services';
import { validateEmail } from '@rocket.chat/tools';

import { emailDomainDefaultBlackList } from './defaultBlockedDomainsList';
import { settings } from '../settings';

const dnsResolveMx = util.promisify(dns.resolveMx);

let emailDomainBlackList: string[] = [];
let emailDomainWhiteList: string[] = [];

settings.watch<string>('Accounts_BlockedDomainsList', (value) => {
	if (!value) {
		emailDomainBlackList = [];
		return;
	}

	emailDomainBlackList = value
		.split(',')
		.filter(Boolean)
		.map((domain) => domain.trim());
});
settings.watch<string>('Accounts_AllowedDomainsList', (value) => {
	if (!value) {
		emailDomainWhiteList = [];
		return;
	}

	emailDomainWhiteList = value
		.split(',')
		.filter(Boolean)
		.map((domain) => domain.trim());
});

export const validateEmailDomain = async function (email: string | undefined) {
	if (!email || !validateEmail(email)) {
		throw new ClientSafeError('error-invalid-email', `Invalid email ${email}`, {
			function: 'RocketChat.validateEmailDomain',
			email,
		});
	}

	const emailDomain = email.substr(email.lastIndexOf('@') + 1);

	if (emailDomainWhiteList.length && !emailDomainWhiteList.includes(emailDomain)) {
		throw new ClientSafeError('error-invalid-domain', 'The email domain is not in whitelist', {
			function: 'RocketChat.validateEmailDomain',
		});
	}
	if (
		emailDomainBlackList.length &&
		(emailDomainBlackList.indexOf(emailDomain) !== -1 ||
			(settings.get('Accounts_UseDefaultBlockedDomainsList') && emailDomainDefaultBlackList.indexOf(emailDomain) !== -1))
	) {
		throw new ClientSafeError('error-email-domain-blacklisted', 'The email domain is blacklisted', {
			function: 'RocketChat.validateEmailDomain',
		});
	}

	if (settings.get('Accounts_UseDNSDomainCheck')) {
		try {
			await dnsResolveMx(emailDomain);
		} catch (e) {
			throw new ClientSafeError('error-invalid-domain', 'Invalid domain', {
				function: 'RocketChat.validateEmailDomain',
			});
		}
	}
};
