import type { IncomingMessage, ServerResponse } from 'node:http';

import { Analytics } from '@rocket.chat/core-services';
import { mountNodeHandler } from '@rocket.chat/http-router';
import { parseCookie } from 'cookie';
import express, { type NextFunction, type Request, type RequestHandler, type Response } from 'express';

import { getSeatsRequestLink } from './lib/license/getSeatsRequestLink';
import { authenticationMiddleware, hasPermissionMiddleware } from '../../server/api/v1/middlewares/authentication';
import { getCheckoutUrl, fallback } from '../../server/lib/cloud/getCheckoutUrl';
import { httpApp } from '../../server/lib/http/httpServer';
import { SystemLogger } from '../../server/lib/logger/system';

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

const treatFailureAsUnauthorized =
	(middleware: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
	async (req: Request, res: Response, next: NextFunction) => {
		try {
			await middleware(req, res, next);
		} catch (err) {
			SystemLogger.error({ msg: 'Failed to authorize the seats request', err });
			req.unauthorized = true;
			next();
		}
	};

router.get(
	'/',
	parseCookies,
	treatFailureAsUnauthorized(authenticationMiddleware({ rejectUnauthorized: false, cookies: true })),
	treatFailureAsUnauthorized(
		hasPermissionMiddleware('manage-cloud', {
			rejectUnauthorized: false,
		}),
	),
	async (req: Request, res) => {
		let url = fallback;
		try {
			const { access_token: _accessToken, ...params } = req.query;
			url = await getSeatsRequestLink(req.unauthorized ? fallback : (await getCheckoutUrl()).url, params);
		} catch (err) {
			SystemLogger.error({ msg: 'Failed to build the seats request link', err });
		}

		try {
			await Analytics.saveSeatRequest();
		} catch (err) {
			SystemLogger.error({ msg: 'Failed to count the seats request', err });
		}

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
	{ prefix: __meteor_runtime_config__.ROOT_URL_PATH_PREFIX || '', paths: ['/requestSeats', '/links/manage-subscription'] },
);
