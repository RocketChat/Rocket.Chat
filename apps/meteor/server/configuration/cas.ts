import { registerLoginHandler } from '@rocket.chat/accounts';
import { mountNodeHandler } from '@rocket.chat/http-router';
import debounce from 'lodash.debounce';

import { casLoginHandler } from '../lib/cas/loginHandler';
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

	registerLoginHandler('cas', casLoginHandler);
}
