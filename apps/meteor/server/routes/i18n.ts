import { match } from 'path-to-regexp';

import { setStaticFilesHeaders } from '../lib/cors/cors';
import { fallbackUrlUnder, routePatternUnder } from '../lib/http/fallbackUrl';
import { httpApp } from '../lib/http/httpServer';
import { getLanguageResourceJSON } from '../lib/i18n';

const matchRoute = match<{ lng: string }>('/:lng.json', { decode: decodeURIComponent });

const mountPath = '/i18n';

httpApp.all(routePatternUnder(mountPath), (c, next) => {
	const url = fallbackUrlUnder(c.env.incoming.url, mountPath);
	if (url === undefined) {
		return next();
	}
	setStaticFilesHeaders(c.env.incoming, c.env.outgoing);

	const match = matchRoute(new URL(url, `https://${c.env.incoming.headers.host}`).pathname);
	const data = match && getLanguageResourceJSON(match.params.lng);
	if (!data) {
		return c.body(null, 400);
	}

	return c.body(data, 200, { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(data)) });
});
