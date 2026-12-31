import type { LoginHandler } from '@rocket.chat/accounts';
import { registerLoginHandler } from '@rocket.chat/accounts';
import { ClientSafeError } from '@rocket.chat/core-services';
import { Users } from '@rocket.chat/models';

export const iframeLoginHandler: LoginHandler = async (options) => {
	if (!options.iframe) {
		return;
	}

	if (typeof options.token !== 'string') {
		throw new ClientSafeError('error-invalid-arguments', 'Invalid arguments');
	}

	const user = await Users.findOne({
		'services.iframe.token': options.token,
	});

	if (user) {
		return {
			userId: user._id,
		};
	}
};

registerLoginHandler('iframe', iframeLoginHandler);
