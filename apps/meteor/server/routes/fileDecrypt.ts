import { setStaticFilesHeaders } from '../lib/cors/cors';
import { fallbackUrlUnder, routePatternUnder } from '../lib/http/fallbackUrl';
import { httpApp } from '../lib/http/httpServer';

const mountPath = '/file-decrypt';

httpApp.all(routePatternUnder(mountPath), (c, next) => {
	if (fallbackUrlUnder(c.env.incoming.url, mountPath) === undefined) {
		return next();
	}
	setStaticFilesHeaders(c.env.incoming, c.env.outgoing);

	return c.text('Not found', 404);
});
