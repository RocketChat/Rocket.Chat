import type { LoginHandler } from '@rocket.chat/accounts';
import { LoginCancelledError, registerLoginHandler } from '@rocket.chat/accounts';

import { settings } from '../../../settings';
import { updateOrCreateUserFromExternalService } from '../../auth/updateOrCreateUserFromExternalService';
import { handleIdentityToken } from './handleIdentityToken';

export const appleLoginHandler: LoginHandler = async (options) => {
	if (!options.identityToken) {
		return;
	}

	if (!settings.get('Accounts_OAuth_Apple')) {
		return;
	}

	const { identityToken, fullName } = options;

	try {
		const clientId = settings.get<string>('Accounts_OAuth_Apple_id') || '';

		const serviceData = await handleIdentityToken(identityToken, clientId);

		const profile: { name?: string } = {};

		const { givenName, familyName } = fullName || {};
		if (givenName && familyName) {
			profile.name = `${givenName} ${familyName}`;
		}

		const result = await updateOrCreateUserFromExternalService('apple', serviceData, { profile });

		if (result?.userId === undefined) {
			return {
				type: 'apple',
				error: new LoginCancelledError('User creation failed from Apple response token'),
			};
		}

		return result;
	} catch (error: any) {
		return {
			type: 'apple',
			error: new LoginCancelledError(error.message),
		};
	}
};

registerLoginHandler('apple', appleLoginHandler);
