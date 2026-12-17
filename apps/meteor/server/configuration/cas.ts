import { mountNodeHandler } from '@rocket.chat/http-router';
import debounce from 'lodash.debounce';
import { Accounts } from 'meteor/accounts-base';

import { loginHandlerCAS } from '../lib/cas/loginHandler';
import { middlewareCAS } from '../lib/cas/middleware';
import { updateCasServices } from '../lib/cas/updateCasService';
import { httpApp } from '../lib/http/httpServer';
import { getRootUrlPathPrefix } from '../lib/rootUrl';
import type { ICachedSettings } from '../settings/CachedSettings';

mountNodeHandler(
	httpApp,
	(req, res) =>
		middlewareCAS(req, res, () => {
			res.writeHead(404);
			res.end();
		}),
	{ prefix: getRootUrlPathPrefix(), paths: ['/_cas'] },
);

export async function configureCAS(settings: ICachedSettings) {
	const _updateCasServices = debounce(updateCasServices, 2000);

	settings.watchByRegex(/^CAS_.+/, async () => {
		await _updateCasServices();
	});

	/*
	 * Register a server-side login handler.
	 * It is called after Accounts.callLoginMethod() is called from client.
	 *
	 */
	Accounts.registerLoginHandler('cas', (options) => {
		const promise = loginHandlerCAS(options);

		// Pretend the promise has been awaited so the types will match -
		// #TODO: Fix registerLoginHandler's type definitions (it accepts promises)
		return promise as unknown as Awaited<typeof promise>;
	});
}
