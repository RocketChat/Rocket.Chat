import { hashLoginToken } from '@rocket.chat/accounts';
import type { ILoginResult } from '@rocket.chat/core-services';
import { ClientSafeError } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';
import { convertFromDaysToMilliseconds } from '@rocket.chat/tools';

export async function loginViaResume(resume: string, loginExpiration: number): Promise<false | ILoginResult> {
	const hashedToken = hashLoginToken(resume);

	const user = await Users.findOne<IUser>(
		{
			'services.resume.loginTokens.hashedToken': hashedToken,
			'active': true,
		},
		{
			projection: {
				'services.resume.loginTokens': 1,
			},
		},
	);
	if (!user) {
		return false;
	}

	const token = user.services?.resume?.loginTokens?.find((token) => token.hashedToken === hashedToken);

	const tokenExpires =
		token && 'when' in token && new Date(new Date(token.when).getTime() + convertFromDaysToMilliseconds(loginExpiration));
	if (tokenExpires && new Date() >= tokenExpires) {
		throw new ClientSafeError(403, 'Your session has expired. Please log in again.');
	}

	return {
		uid: user._id,
		token: resume,
		hashedToken,
		type: 'resume',
		...(tokenExpires && { tokenExpires }),
	};
}
