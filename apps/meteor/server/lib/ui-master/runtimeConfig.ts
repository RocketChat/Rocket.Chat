import { createHash } from 'node:crypto';

import { settings } from '../../settings';
import { setStaticFilesHeaders } from '../cors/cors';
import { fallbackUrlUnder, routePatternUnder } from '../http/fallbackUrl';
import { httpApp } from '../http/httpServer';
import { getRootUrl, getRootUrlPathPrefix } from '../rootUrl';
import { getClientVersion } from './clientVersion';

const { _id: arch, versionRefreshable, versionNonRefreshable } = getClientVersion();

/** The globals the web client reads from the page: where the server is and which build the page loads. */
export const getRuntimeConfig = () => ({
	ROOT_URL: getRootUrl(),
	ROOT_URL_PATH_PREFIX: getRootUrlPathPrefix(),
	isModern: true,
	autoupdate: { versions: { [arch]: { versionRefreshable, versionNonRefreshable } } },
});

// A string literal, so the config can sit inside a <script> tag without closing it.
const serializedRuntimeConfig = (): string => JSON.stringify(encodeURIComponent(JSON.stringify(getRuntimeConfig())));

const runtimeConfigScript = (serialized: string): string => `__meteor_runtime_config__ = JSON.parse(decodeURIComponent(${serialized}))`;

let lastHash: { serialized: string; hash: string } | undefined;

const hashOf = (serialized: string): string => {
	if (lastHash?.serialized !== serialized) {
		lastHash = { serialized, hash: createHash('sha1').update(serialized).digest('hex') };
	}
	return lastHash.hash;
};

/**
 * The tag that gives the page its runtime config: inline, or, while the Content-Security-Policy forbids inline scripts,
 * a script whose URL names the config by its hash.
 */
export const runtimeConfigTag = (): string => {
	const serialized = serializedRuntimeConfig();
	if (!settings.get<boolean>('Enable_CSP')) {
		return `<script type="text/javascript">${runtimeConfigScript(serialized)}</script>`;
	}
	return `<script type="text/javascript" src="${getRuntimeConfig().ROOT_URL_PATH_PREFIX}/meteor_runtime_config.js?hash=${hashOf(serialized)}"></script>`;
};

// Only the current hash is answered: a config cached under another one would tell the client it runs another build.
httpApp.on(['GET', 'HEAD'], routePatternUnder('/meteor_runtime_config.js'), (c, next) => {
	const url = fallbackUrlUnder(c.env.incoming.url, '/meteor_runtime_config.js');
	if (url === undefined || new URL(url, 'http://localhost').pathname !== '/') {
		return next();
	}

	setStaticFilesHeaders(c.env.incoming, c.env.outgoing);
	if (new URL(url, 'http://localhost').searchParams.get('hash') !== hashOf(serializedRuntimeConfig())) {
		return c.body(null, 404);
	}
	return c.body(`__meteor_runtime_config__ = ${JSON.stringify(getRuntimeConfig())};`, 200, {
		'Content-Type': 'application/javascript; charset=UTF-8',
		'Cache-Control': 'public, max-age=3600',
	});
});
