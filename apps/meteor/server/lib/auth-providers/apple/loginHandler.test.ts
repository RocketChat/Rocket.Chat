import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'expect';
import { ModuleMocker } from 'jest-mock';

import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';

const mocks = new ModuleMocker(globalThis);

const Accounts = {
	registerLoginHandler: mocks.fn<typeof import('meteor/accounts-base').Accounts.registerLoginHandler>(),
	LoginCancelledError: { numericError: 400 },
};

const settings = { get: mocks.fn<(key: string) => unknown>() };

const handleIdentityToken = mocks.fn<typeof import('./handleIdentityToken').handleIdentityToken>();

const updateOrCreateUserFromExternalService =
	mocks.fn<typeof import('../../auth/updateOrCreateUserFromExternalService').updateOrCreateUserFromExternalService>();

describe('Apple OAuth loginHandler', () => {
	let loginHandlerCallback: Parameters<typeof Accounts.registerLoginHandler>[1];

	before(() => {
		mock.module(require.resolve('meteor/accounts-base'), { exports: { Accounts } });
		mock.module('../../../settings', { exports: { settings } });
		mock.module('../../auth/updateOrCreateUserFromExternalService', { exports: { updateOrCreateUserFromExternalService } });
		mock.module('./handleIdentityToken', { exports: { handleIdentityToken } });
		requireFresh(require, './loginHandler');
		loginHandlerCallback = Accounts.registerLoginHandler.mock.calls[0][1];
	});
	after(() => mock.restoreAll());

	beforeEach(() => {
		mocks.clearAllMocks();
		settings.get.mockImplementation((key) => {
			if (key === 'Accounts_OAuth_Apple') return true;
			if (key === 'Accounts_OAuth_Apple_id') return 'com.yourcompany.app';
			return null;
		});
	});

	it('should not use the client-provided email if Apple does not provide one', async () => {
		handleIdentityToken.mockResolvedValue({
			id: 'apple-sub-123',
		});

		const maliciousLoginRequest = {
			identityToken: 'valid.token.without_email',
			email: 'alice@email.tld',
			fullName: { givenName: 'Alice', familyName: 'Sender' },
		};

		updateOrCreateUserFromExternalService.mockResolvedValue({ type: 'apple', userId: 'new-user-id' });

		await loginHandlerCallback(maliciousLoginRequest);

		expect(updateOrCreateUserFromExternalService).toHaveBeenCalledWith(
			'apple',
			{ id: 'apple-sub-123' },
			{ profile: { name: 'Alice Sender' } },
		);
	});

	it('should successfully pass the email if Apple natively provides it in the signed JWT', async () => {
		handleIdentityToken.mockResolvedValue({
			id: 'apple-sub-123',
			email: 'legit@email.tld',
		});

		const legitLoginRequest = {
			identityToken: 'valid.token.with_email',
			fullName: { givenName: 'John', familyName: 'Doe' },
		};

		updateOrCreateUserFromExternalService.mockResolvedValue({ type: 'apple', userId: 'user-id' });

		await loginHandlerCallback(legitLoginRequest);

		expect(updateOrCreateUserFromExternalService).toHaveBeenCalledWith(
			'apple',
			{ id: 'apple-sub-123', email: 'legit@email.tld' },
			{ profile: { name: 'John Doe' } },
		);
	});

	it('should pass empty client id to token validation when setting is not configured', async () => {
		settings.get.mockImplementation((key) => {
			if (key === 'Accounts_OAuth_Apple') return true;
			if (key === 'Accounts_OAuth_Apple_id') return '';
			return null;
		});

		handleIdentityToken.mockResolvedValue({ id: 'apple-sub-123' });
		updateOrCreateUserFromExternalService.mockResolvedValue({ type: 'apple', userId: 'user-id' });

		await loginHandlerCallback({
			identityToken: 'valid.token.with_mobile_default_audience',
			fullName: { givenName: 'Mobile', familyName: 'User' },
		});

		expect(handleIdentityToken).toHaveBeenCalledWith('valid.token.with_mobile_default_audience', '');
	});
});
