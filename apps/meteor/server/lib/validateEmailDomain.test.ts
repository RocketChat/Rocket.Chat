import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { expect } from 'chai';
import sinon from 'sinon';

const settingValues = new Map<string, string | boolean>();
const watchCallbacks = new Map<string, (value: string) => void>();

const setSetting = (key: string, value: string | boolean) => {
	settingValues.set(key, value);
	if (typeof value === 'string') {
		watchCallbacks.get(key)?.(value);
	}
};

const resolveMx = sinon.stub();

let validateEmailDomain: typeof import('./validateEmailDomain').validateEmailDomain;

const expectClientSafeError = async (promise: Promise<unknown>, expectedError: string) => {
	let caught: unknown;
	try {
		await promise;
	} catch (error) {
		caught = error;
	}
	expect(caught, `Expected ClientSafeError "${expectedError}" to be thrown`).to.be.instanceOf(ClientSafeError);
	if (caught instanceof ClientSafeError) {
		expect(caught.isClientSafe).to.be.true;
		expect(caught.error).to.equal(expectedError);
	}
};

describe('validateEmailDomain', () => {
	before(async () => {
		mock.module('node:dns', {
			exports: {
				default: { resolveMx },
				resolveMx,
			},
		});
		mock.module('../settings', {
			exports: {
				settings: {
					get: (key: string) => settingValues.get(key),
					watch: (key: string, cb: (value: string) => void) => {
						watchCallbacks.set(key, cb);
						const current = settingValues.get(key);
						if (typeof current === 'string') {
							cb(current);
						}
					},
				},
			},
		});

		({ validateEmailDomain } = await import('./validateEmailDomain'));
	});

	after(() => {
		resolveMx.reset();
		mock.restoreAll();
	});

	beforeEach(() => {
		resolveMx.reset();
		resolveMx.callsFake((_domain: string, cb: (err: Error | null, addresses?: unknown[]) => void) => {
			cb(null, [{ exchange: 'mx.example.com', priority: 10 }]);
		});

		setSetting('Accounts_AllowedDomainsList', '');
		setSetting('Accounts_BlockedDomainsList', '');
		setSetting('Accounts_UseDefaultBlockedDomainsList', true);
		setSetting('Accounts_UseDNSDomainCheck', false);
	});

	it('should reject missing or invalid email addresses', async () => {
		await expectClientSafeError(validateEmailDomain(undefined), 'error-invalid-email');
		await expectClientSafeError(validateEmailDomain(''), 'error-invalid-email');
		await expectClientSafeError(validateEmailDomain('not-an-email'), 'error-invalid-email');
	});

	it('should reject domains in the default blocklist even when custom blocklist is empty', async () => {
		await expectClientSafeError(validateEmailDomain('user@10minutemail.com'), 'error-email-domain-blacklisted');
		await expectClientSafeError(validateEmailDomain('user@10MinuteMail.COM'), 'error-email-domain-blacklisted');
	});

	it('should allow default-blocklisted domains when Accounts_UseDefaultBlockedDomainsList is disabled', async () => {
		setSetting('Accounts_UseDefaultBlockedDomainsList', false);

		expect(await validateEmailDomain('user@10minutemail.com')).to.be.undefined;
	});

	it('should reject domains listed in Accounts_BlockedDomainsList', async () => {
		setSetting('Accounts_UseDefaultBlockedDomainsList', false);
		setSetting('Accounts_BlockedDomainsList', 'blocked.example, spam.example');

		await expectClientSafeError(validateEmailDomain('user@blocked.example'), 'error-email-domain-blacklisted');
		await expectClientSafeError(validateEmailDomain('user@SPAM.EXAMPLE'), 'error-email-domain-blacklisted');
		expect(await validateEmailDomain('user@allowed.example')).to.be.undefined;
	});

	it('should enforce Accounts_AllowedDomainsList case-insensitively and ignore empty entries', async () => {
		setSetting('Accounts_AllowedDomainsList', 'company.example, ');

		expect(await validateEmailDomain('user@company.example')).to.be.undefined;
		expect(await validateEmailDomain('user@Company.EXAMPLE')).to.be.undefined;
		await expectClientSafeError(validateEmailDomain('user@other.example'), 'error-invalid-domain');

		setSetting('Accounts_AllowedDomainsList', '   ');
		expect(await validateEmailDomain('user@other.example')).to.be.undefined;
	});

	it('should enforce DNS MX record checks when Accounts_UseDNSDomainCheck is enabled', async () => {
		setSetting('Accounts_UseDNSDomainCheck', true);

		expect(await validateEmailDomain('user@valid.example')).to.be.undefined;
		expect(resolveMx.calledOnceWith('valid.example')).to.be.true;

		resolveMx.callsFake((_domain: string, cb: (err: Error | null) => void) => {
			cb(new Error('ENOTFOUND'));
		});
		await expectClientSafeError(validateEmailDomain('user@missing-mx.example'), 'error-invalid-domain');
	});
});
