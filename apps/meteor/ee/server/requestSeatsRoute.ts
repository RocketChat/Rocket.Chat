import { Analytics } from '@rocket.chat/core-services';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebApp } from 'meteor/webapp';

import { getSeatsRequestLink } from './lib/license/getSeatsRequestLink';
import { authenticationMiddleware, hasPermissionMiddleware } from '../../server/api/v1/middlewares/authentication';
import { getCheckoutUrl, fallback } from '../../server/lib/cloud/getCheckoutUrl';
import { SystemLogger } from '../../server/lib/logger/system';

const apiServer = express();

WebApp.connectHandlers.use(apiServer);

// oxlint-disable-next-line new-cap
const router = express.Router();

apiServer.use('/requestSeats', router);
apiServer.use('/links/manage-subscription', router);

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

router.use(treatFailureAsUnauthorized(authenticationMiddleware({ rejectUnauthorized: false, cookies: true })));

router.use(
	treatFailureAsUnauthorized(
		hasPermissionMiddleware('manage-cloud', {
			rejectUnauthorized: false,
		}),
	),
);

router.get('/', async (req: Request, res) => {
	let url = fallback;
	try {
		url = await getSeatsRequestLink(req.unauthorized ? fallback : (await getCheckoutUrl()).url, req.query);

		await Analytics.saveSeatRequest();
	} catch (err) {
		SystemLogger.error({ msg: 'Failed to build the seats request link', err });
	}

	res.writeHead(302, { Location: url });
	res.end();
});
