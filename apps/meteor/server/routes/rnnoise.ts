import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { Readable } from 'node:stream';

import { setStaticFilesHeaders } from '../lib/cors/cors';
import { fallbackUrlUnder, routePatternUnder } from '../lib/http/fallbackUrl';
import { httpApp } from '../lib/http/httpServer';
import { SystemLogger } from '../lib/logger/system';

declare const __meteor_bootstrap__: { serverDir: string };

// Meteor's `require.resolve` answers with module ids rather than paths, so resolve the way Node does from the
// directory the server's npm packages are installed in. The server's own directory, not the working one: a bundle is
// started from its root, with the packages under `programs/server`.
const nodeRequire = createRequire(path.join(__meteor_bootstrap__.serverDir, 'npm', 'index.js'));

/** Each file the route serves, by the package export it is published under: nothing else in the package is reachable. */
const FILES = new Map(
	Object.entries({
		'/rnnoise-worklet.js': { specifier: '@sapphi-red/web-noise-suppressor/rnnoiseWorklet.js', contentType: 'text/javascript' },
		'/rnnoise.wasm': { specifier: '@sapphi-red/web-noise-suppressor/rnnoise.wasm', contentType: 'application/wasm' },
		'/rnnoise_simd.wasm': { specifier: '@sapphi-red/web-noise-suppressor/rnnoise_simd.wasm', contentType: 'application/wasm' },
	}),
);

const mountPath = '/video-conference/rnnoise';

/** Serves RNNoise to the conference window from the installed package, so clients never fetch it from a third party. */
httpApp.all(routePatternUnder(mountPath), async (c, next) => {
	const url = fallbackUrlUnder(c.env.incoming.url, mountPath);
	if (url === undefined) {
		return next();
	}
	setStaticFilesHeaders(c.env.incoming, c.env.outgoing);

	const { method } = c.req;
	const asset = method === 'GET' || method === 'HEAD' ? FILES.get(new URL(url, 'http://localhost').pathname) : undefined;
	if (!asset) {
		return c.body(null, 404);
	}

	let filePath: string;
	try {
		filePath = nodeRequire.resolve(asset.specifier);
	} catch (err) {
		SystemLogger.error({ msg: 'RNNoise is not installed', err });
		return c.body(null, 404);
	}

	const stats = await stat(filePath).catch(() => undefined);
	if (!stats?.isFile()) {
		return c.body(null, 404);
	}

	// Revalidated on every load rather than kept for a while: the URL has no version, so an upgraded package would
	// otherwise be paired with an old worklet.
	const lastModified = stats.mtime.toUTCString();
	if (c.req.header('if-modified-since') === lastModified) {
		return c.body(null, 304);
	}

	const headers = {
		'Content-Type': asset.contentType,
		'Content-Length': String(stats.size),
		'Cache-Control': 'no-cache',
		'Last-Modified': lastModified,
	};
	if (method === 'HEAD') {
		return c.body(null, 200, headers);
	}

	const file = createReadStream(filePath).on('error', (err) => SystemLogger.warn({ msg: 'RNNoise could not be sent', err }));
	return c.body(Readable.toWeb(file) as ReadableStream, 200, headers);
});
