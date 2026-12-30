import { ClientSafeError } from '@rocket.chat/core-services';
import type { ServerMethods } from '@rocket.chat/ddp-client';

import { methodDeprecationLogger } from '../../lib/deprecationWarningLogger';
import { registerMethods } from '../../lib/methods/invokeMethod';
import { settings } from '../../settings';

registerMethods<ServerMethods>({
	checkRegistrationSecretURL(hash) {
		methodDeprecationLogger.method('checkRegistrationSecretURL', '10.0.0', '/v1/users.checkRegistrationSecret');
		if (typeof hash !== 'string') {
			throw new ClientSafeError('error-invalid-arguments', 'Invalid arguments', {
				method: 'checkRegistrationSecretURL',
			});
		}

		return hash === settings.get('Accounts_RegistrationForm_SecretURL');
	},
});
