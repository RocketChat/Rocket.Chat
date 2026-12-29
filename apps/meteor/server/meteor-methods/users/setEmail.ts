import { ClientSafeError } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import type { Meteor } from 'meteor/meteor';

import { setEmail } from '../../lib/users/setEmail';
import { settings } from '../../settings';

export const setEmailFunction = async (email: string, user: Meteor.User | IUser) => {
	if (!settings.get('Accounts_AllowEmailChange')) {
		throw new ClientSafeError('error-action-not-allowed', 'Changing email is not allowed', {
			method: 'setEmail',
			action: 'Changing_email',
		});
	}

	if (user.emails?.[0]?.address === email) {
		return email;
	}

	if (!(await setEmail(user._id, email))) {
		throw new ClientSafeError('error-could-not-change-email', 'Could not change email', {
			method: 'setEmail',
		});
	}

	return email;
};
