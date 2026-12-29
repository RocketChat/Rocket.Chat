import { Random } from '@rocket.chat/random';

import { callLoginMethod, registerLoginWithMethod } from '../accounts';

registerLoginWithMethod('loginWithCas', (_?: unknown, callback?: (err?: any) => void) => {
	const credentialToken = Random.id();
	import('../../lib/openCASLoginPopup')
		.then(({ openCASLoginPopup }) => openCASLoginPopup(credentialToken))
		.then((loginToken) => {
			if (!loginToken) {
				throw new Error('CAS login was not completed');
			}

			return callLoginMethod({ cas: { credentialToken: loginToken } });
		})
		.then(() => callback?.())
		.catch(callback);
});
