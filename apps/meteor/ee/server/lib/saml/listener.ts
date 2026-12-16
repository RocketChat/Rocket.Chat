import type { IncomingMessage, ServerResponse } from 'node:http';

import { mountNodeHandler } from '@rocket.chat/http-router';
import { License } from '@rocket.chat/license';
import bodyParser from 'body-parser';
import express from 'express';

import { httpApp } from '../../../../server/lib/http/httpServer';
import { SystemLogger } from '../../../../server/lib/logger/system';
import { getRootUrlPathPrefix } from '../../../../server/lib/rootUrl';
import { getWorkspaceURL } from '../../../../server/lib/utils/getURL';
import type { ISAMLAction } from './definition/ISAMLAction';
import { SAML } from './lib/SAML';
import { SAMLUtils } from './lib/Utils';

const samlUrlToObject = function (url: string | undefined): ISAMLAction | null {
	// req.url will be '/_saml/<action>/<service name>/<credentialToken>'
	if (!url) {
		return null;
	}

	const splitUrl = url.split('?');
	const splitPath = splitUrl[0].split('/');

	// Any non-saml request will continue down the default
	// middlewares.
	if (splitPath[1] !== '_saml') {
		return null;
	}

	const result = {
		actionName: splitPath[2],
		serviceName: splitPath[3],
		credentialToken: splitPath[4],
	};

	SAMLUtils.log(result);
	return result;
};

const middleware = async function (req: express.Request, res: ServerResponse, next: (err?: any) => void): Promise<void> {
	// Make sure to catch any exceptions because otherwise we'd crash
	// the runner
	try {
		const samlObject = samlUrlToObject(req.url);
		if (!samlObject?.serviceName) {
			next();
			return;
		}

		if (!samlObject.actionName) {
			throw new Error('Missing SAML action');
		}

		const service = SAMLUtils.getServiceProviderOptions(samlObject.serviceName);
		if (!service) {
			SystemLogger.error({
				msg: 'SAML service provider not found',
				serviceName: samlObject.serviceName,
			});
			throw new Error('SAML Service Provider not found.');
		}

		await SAML.processRequest(req, res, service, samlObject);
	} catch (err) {
		// @ToDo: Ideally we should send some error message to the client, but there's no way to do it on a redirect right now.
		SystemLogger.error({ err });

		if (!res.headersSent) {
			const url = getWorkspaceURL('home');
			res.writeHead(302, {
				Location: url,
			});
			res.end();
		}
	}
};

const samlApp = express();
samlApp.disable('x-powered-by');
samlApp.set('query parser', 'simple');
samlApp.use(
	bodyParser.json(),
	express.urlencoded({
		extended: true,
		limit: '50mb',
	}),
	middleware,
);

const handle: (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => unknown = samlApp;

const notFound = (res: ServerResponse) => {
	res.writeHead(404);
	res.end();
};

mountNodeHandler(
	httpApp,
	(req, res, next) => (License.hasModule('saml-enterprise') ? handle(req, res, (err) => (err ? next(err) : notFound(res))) : notFound(res)),
	{ prefix: getRootUrlPathPrefix(), paths: ['/_saml'] },
);
