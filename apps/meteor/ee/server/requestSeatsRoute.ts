import type { IncomingMessage, ServerResponse } from 'node:http';

import { Analytics } from '@rocket.chat/core-services';
import { mountNodeHandler } from '@rocket.chat/http-router';
import { parseCookie } from 'cookie';
import express, { type Request, type RequestHandler } from 'express';

import { getSeatsRequestLink } from './lib/license/getSeatsRequestLink';
import { authenticationMiddleware, hasPermissionMiddleware } from '../../server/api/v1/middlewares/authentication';
import { getCheckoutUrl, fallback } from '../../server/lib/cloud/getCheckoutUrl';
import { httpApp } from '../../server/lib/http/httpServer';
import { getRootUrlPathPrefix } from '../../server/lib/rootUrl';

const apiServer = express();
apiServer.disable('x-powered-by');

// oxlint-disable-next-line new-cap
const router = express.Router();

apiServer.use('/requestSeats', router);
apiServer.use('/links/manage-subscription', router);

// on the answering route only: a request handed on must reach Meteor's cookie parser untouched
const parseCookies: RequestHandler = (req, _res, next) => {
	req.cookies = parseCookie(req.headers.cookie ?? '');
	next();
};

router.get(
	'/',
	parseCookies,
	authenticationMiddleware({ rejectUnauthorized: false, cookies: true }),
	hasPermissionMiddleware('manage-cloud', {
		rejectUnauthorized: false,
	}),
	async (req: Request, res) => {
		const { access_token: _accessToken, ...params } = req.query as Record<string, string>;
		const url = await getSeatsRequestLink(req.unauthorized ? fallback : (await getCheckoutUrl()).url, params);

		await Analytics.saveSeatRequest();

		res.writeHead(302, { Location: url });
		res.end();
	},
);

const handle: (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => unknown = apiServer;

mountNodeHandler(
	httpApp,
	(req, res, next) => {
		res.setHeader('Access-Control-Allow-Origin', '*');
		return handle(req, res, next);
	},
	{ prefix: getRootUrlPathPrefix(), paths: ['/requestSeats', '/links/manage-subscription'] },
);
