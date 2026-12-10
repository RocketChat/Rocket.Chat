import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';

import { nodeHandler } from '@rocket.chat/http-router';
import type { Context } from 'hono';

import { nodeLoggerMiddleware } from '../api/v1/middlewares/logger';
import { setStaticFilesHeaders } from '../lib/cors/cors';
import { fallbackUrlUnder, routePatternUnder } from '../lib/http/fallbackUrl';
import { httpApp } from '../lib/http/httpServer';
import { HttpLogger } from '../lib/logger/http';
import { SystemLogger } from '../lib/logger/system';
import {
	BACKGROUND_EFFECTS_MOUNT_PATH as mountPath,
	getBackgroundEffectsCatalogue,
	reportMissingBackgroundEffectsFile,
} from '../lib/video-conference/backgroundEffectsCatalogue';

const notFound = (c: Context) => c.body(null, 404);

/**
 * Serves the background effects' files from the installation, so clients never reach a third party and airgapped
 * workspaces work. Every URL carries the version of its file and is cached for a year.
 */
httpApp.all(routePatternUnder(mountPath), nodeHandler(nodeLoggerMiddleware(HttpLogger)), async (c, next) => {
	const url = fallbackUrlUnder(c.env.incoming.url, mountPath);
	if (url === undefined) {
		return next();
	}
	setStaticFilesHeaders(c.env.incoming, c.env.outgoing);

	if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
		return notFound(c);
	}

	const catalogue = await getBackgroundEffectsCatalogue().catch(() => undefined);
	const served = catalogue?.files.get(new URL(url, 'http://localhost').pathname);
	if (!served) {
		return notFound(c);
	}

	const stats = await stat(served.file).catch(() => undefined);
	if (!stats?.isFile()) {
		reportMissingBackgroundEffectsFile(served.file);
		return notFound(c);
	}

	const headers = {
		'Content-Type': served.contentType,
		'Content-Length': String(stats.size),
		'Cache-Control': 'public, max-age=31536000, immutable',
	};
	if (c.req.method === 'HEAD') {
		return c.body(null, 200, headers);
	}

	const stream = createReadStream(served.file);
	stream.on('error', (err) => SystemLogger.warn({ msg: 'A background effects file could not be sent', file: served.file, err }));
	return c.body(Readable.toWeb(stream) as ReadableStream, 200, headers);
});
