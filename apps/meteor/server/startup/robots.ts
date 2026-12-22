import type { RootMiddleware } from '@rocket.chat/http-router';

import { setStaticFilesHeaders } from '../lib/cors/cors';
import { fallbackUrlUnder, routePatternUnder } from '../lib/http/fallbackUrl';
import { httpApp } from '../lib/http/httpServer';
import { getRootUrlPathPrefix } from '../lib/rootUrl';
import { settings } from '../settings';

const serveRobots: RootMiddleware = async (c, next) => {
	if (fallbackUrlUnder(c.env.incoming.url, '/robots.txt') === undefined) {
		return next();
	}
	setStaticFilesHeaders(c.env.incoming, c.env.outgoing);
	return c.body(settings.get<string>('Robot_Instructions_File_Content') ?? '', 200, { 'Content-Type': 'text/plain; charset=UTF-8' });
};

httpApp.all(routePatternUnder('/robots.txt'), serveRobots);

// crawlers look for it at the root of the host, whatever the path prefix
if (getRootUrlPathPrefix()) {
	httpApp.all('/robots.txt', serveRobots);
}
