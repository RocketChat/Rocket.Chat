import { Random } from '@rocket.chat/random';

import { callLoginMethod, registerLoginWithMethod } from '../accounts';

declare module 'meteor/meteor' {
	// oxlint-disable-next-line @typescript-eslint/no-namespace
	namespace Meteor {
		function loginWithCas(_?: unknown, callback?: (err?: any) => void): void;
	}
}

registerLoginWithMethod('loginWithCas', (_?: unknown, callback?: (err?: any) => void) => {
	const credentialToken = Random.id();
	import('../../lib/openCASLoginPopup')
		.then(({ openCASLoginPopup }) => openCASLoginPopup(credentialToken))
		.then((loginToken) => {
			if (!loginToken) {
				throw new Error('CAS login was not completed');
			}

			return callLoginMethod({ methodArguments: [{ cas: { credentialToken: loginToken } }] });
		})
		.then(() => callback?.())
		.catch(callback);
});
