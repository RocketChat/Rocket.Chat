import dns from 'node:dns';
import util from 'node:util';

import { ClientSafeError } from '@rocket.chat/core-services';
import { validateEmail } from '@rocket.chat/tools';

import { settings } from '../settings';
import { emailDomainDefaultBlackList } from './defaultBlockedDomainsList';

const dnsResolveMx = util.promisify(dns.resolveMx);

let emailDomainBlackList: string[] = [];
let emailDomainWhiteList: string[] = [];

const parseDomainList = (value: string | undefined): string[] => {
	if (!value) {
		return [];
	}

	return value
		.split(',')
		.map((domain) => domain.trim().toLowerCase())
		.filter(Boolean);
};

settings.watch<string>('Accounts_BlockedDomainsList', (value) => {
	emailDomainBlackList = parseDomainList(value);
});
settings.watch<string>('Accounts_AllowedDomainsList', (value) => {
	emailDomainWhiteList = parseDomainList(value);
});

export const validateEmailDomain = async function (email: string | undefined) {
	if (!email || !validateEmail(email)) {
		throw new ClientSafeError('error-invalid-email', `Invalid email ${email}`, {
			function: 'RocketChat.validateEmailDomain',
			email,
		});
	}

	const emailDomain = email.slice(email.lastIndexOf('@') + 1).toLowerCase();

	if (emailDomainWhiteList.length && !emailDomainWhiteList.includes(emailDomain)) {
		throw new ClientSafeError('error-invalid-domain', 'The email domain is not in whitelist', {
			function: 'RocketChat.validateEmailDomain',
		});
	}
	if (
		emailDomainBlackList.includes(emailDomain) ||
		(settings.get('Accounts_UseDefaultBlockedDomainsList') && emailDomainDefaultBlackList.includes(emailDomain))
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
