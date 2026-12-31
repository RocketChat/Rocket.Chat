import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import sinon from 'sinon';

class LoginCancelledError extends ClientSafeError {
	constructor(reason: string) {
		super(0x8acdc2f, reason);
	}
}

const registerLoginHandler = sinon.stub<Parameters<typeof import('@rocket.chat/accounts').registerLoginHandler>, void>();

const settings = { get: sinon.stub<[string], unknown>() };

const context = { onError: sinon.stub(), loginExpirationInDays: undefined };

const handleIdentityToken = sinon.stub<
	Parameters<typeof import('./handleIdentityToken').handleIdentityToken>,
	ReturnType<typeof import('./handleIdentityToken').handleIdentityToken>
>();

const updateOrCreateUserFromExternalService = sinon.stub<
	Parameters<typeof import('../../auth/updateOrCreateUserFromExternalService').updateOrCreateUserFromExternalService>,
	ReturnType<typeof import('../../auth/updateOrCreateUserFromExternalService').updateOrCreateUserFromExternalService>
>();

describe('Apple OAuth loginHandler', () => {
	let loginHandlerCallback: Parameters<typeof registerLoginHandler>[1];

	before(async () => {
		mock.module('@rocket.chat/accounts', { exports: { registerLoginHandler, LoginCancelledError } });
		mock.module('../../../settings', { exports: { settings } });
		mock.module('../../auth/updateOrCreateUserFromExternalService', { exports: { updateOrCreateUserFromExternalService } });
		mock.module('./handleIdentityToken', { exports: { handleIdentityToken } });
		await import('./loginHandler');
		loginHandlerCallback = registerLoginHandler.args[0][1];
	});
	after(() => mock.restoreAll());

	beforeEach(() => {
		settings.get.resetHistory();
		handleIdentityToken.resetHistory();
		updateOrCreateUserFromExternalService.resetHistory();
		settings.get.callsFake((key) => {
			if (key === 'Accounts_OAuth_Apple') return true;
			if (key === 'Accounts_OAuth_Apple_id') return 'com.yourcompany.app';
			return null;
		});
	});

	it('should not use the client-provided email if Apple does not provide one', async () => {
		handleIdentityToken.resolves({
			id: 'apple-sub-123',
		});

		const maliciousLoginRequest = {
			identityToken: 'valid.token.without_email',
			email: 'alice@email.tld',
			fullName: { givenName: 'Alice', familyName: 'Sender' },
		};

		updateOrCreateUserFromExternalService.resolves({ type: 'apple', userId: 'new-user-id' });

		await loginHandlerCallback(maliciousLoginRequest, context);

		sinon.assert.calledWithExactly(
			updateOrCreateUserFromExternalService,
			'apple',
			{ id: 'apple-sub-123' },
			{ profile: { name: 'Alice Sender' } },
		);
	});

	it('should successfully pass the email if Apple natively provides it in the signed JWT', async () => {
		handleIdentityToken.resolves({
			id: 'apple-sub-123',
			email: 'legit@email.tld',
		});

		const legitLoginRequest = {
			identityToken: 'valid.token.with_email',
			fullName: { givenName: 'John', familyName: 'Doe' },
		};

		updateOrCreateUserFromExternalService.resolves({ type: 'apple', userId: 'user-id' });

		await loginHandlerCallback(legitLoginRequest, context);

		sinon.assert.calledWithExactly(
			updateOrCreateUserFromExternalService,
			'apple',
			{ id: 'apple-sub-123', email: 'legit@email.tld' },
			{ profile: { name: 'John Doe' } },
		);
	});

	it('should pass empty client id to token validation when setting is not configured', async () => {
		settings.get.callsFake((key) => {
			if (key === 'Accounts_OAuth_Apple') return true;
			if (key === 'Accounts_OAuth_Apple_id') return '';
			return null;
		});

		handleIdentityToken.resolves({ id: 'apple-sub-123' });
		updateOrCreateUserFromExternalService.resolves({ type: 'apple', userId: 'user-id' });

		await loginHandlerCallback(
			{
				identityToken: 'valid.token.with_mobile_default_audience',
				fullName: { givenName: 'Mobile', familyName: 'User' },
			},
			context,
		);

		sinon.assert.calledWithExactly(handleIdentityToken, 'valid.token.with_mobile_default_audience', '');
	});
});
