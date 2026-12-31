import manifest from './pwaManifestDefaults.json';
import { fallbackUrlUnder, pathnameOf, routePatternUnder } from '../lib/http/fallbackUrl';
import { httpApp } from '../lib/http/httpServer';
import { settings } from '../settings';

const mountPath = '/images';

httpApp.get(routePatternUnder(mountPath), (c, next) => {
	const url = fallbackUrlUnder(c.env.incoming.url, mountPath);
	if (!url || pathnameOf(url) !== '/manifest.json') {
		return next();
	}

	const siteName = settings.get<string>('Site_Name')?.trim();
	return c.json(
		{
			...manifest,
			name: siteName || manifest.name,
			short_name: siteName || manifest.short_name,
		},
		200,
		{ 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-cache' },
	);
});
