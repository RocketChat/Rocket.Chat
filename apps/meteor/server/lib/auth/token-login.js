import { registerLoginHandler } from '@rocket.chat/accounts';
import { ClientSafeError } from '@rocket.chat/core-services';
import { Users } from '@rocket.chat/models';

export const loginTokenLoginHandler = async (options) => {
	if (!options.loginToken) {
		return;
	}

	if (typeof options.loginToken !== 'string') {
		throw new ClientSafeError('error-invalid-arguments', 'Invalid arguments');
	}

	const user = await Users.findOne({
		'services.loginToken.token': options.loginToken,
	});

	if (user) {
		await Users.updateOne({ _id: user._id }, { $unset: { 'services.loginToken': 1 } });

		return {
			userId: user._id,
		};
	}
};

registerLoginHandler('login-token', loginTokenLoginHandler);
