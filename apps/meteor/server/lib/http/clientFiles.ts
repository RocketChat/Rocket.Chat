import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

import { RESPONSE_ALREADY_SENT } from '@rocket.chat/http-router';
import type { HttpBindings } from '@rocket.chat/http-router';
import type { Context } from 'hono';
import send from 'send';

import { fallbackUrlUnder, pathnameOf, routePatternUnder } from './fallbackUrl';
import { httpApp } from './httpServer';
import { setStaticFilesHeaders } from '../cors/cors';
import { SystemLogger } from '../logger/system';

type RootContext = Context<{ Bindings: HttpBindings }>;

/**
 * The directory the web client's files are served from: `programs/client` in a server bundle, else the app's `public/`
 * when run by `meteor run`.
 */
export const clientFilesDir = (cwd = process.cwd()): string => {
	const bundled = path.resolve(cwd, '../client');
	return existsSync(bundled) ? bundled : path.resolve(cwd, '../../../../../public');
};

const isFile = (entry: { isFile(): boolean; isSymbolicLink(): boolean }, absolutePath: string) => {
	if (!entry.isSymbolicLink()) {
		return entry.isFile();
	}
	try {
		return statSync(absolutePath).isFile();
	} catch {
		return false;
	}
};

const listFiles = (dir: string): Set<string> => {
	try {
		return new Set(
			readdirSync(dir, { recursive: true, withFileTypes: true })
				.filter((entry) => isFile(entry, path.join(entry.parentPath, entry.name)))
				.map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)).split(path.sep))
				.filter((segments) => !segments.some((segment) => segment.startsWith('.')))
				.map((segments) => segments.join('/')),
		);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
			SystemLogger.error({ msg: 'Could not list the web client files', dir, err: error });
		}
		return new Set();
	}
};

const dir = clientFilesDir();
const files = listFiles(dir);

const isBundlePath = (relativePath: string) => /^bundle(\/|$)/.test(relativePath);

const decodedPath = (relativePath: string): string | undefined => {
	if (/%2f|%5c/i.test(relativePath)) {
		return;
	}
	try {
		return decodeURIComponent(relativePath);
	} catch {
		return undefined;
	}
};

/**
 * Answers with the client file at `relativePath` (as received, percent-encoded), or `undefined` when the client has no
 * such file. A file missing under `bundle/` is a 404, so a chunk missing from the build fails to load instead of being
 * cached for good as the page.
 */
export const serveClientFile = (c: RootContext, relativePath: string): Response | undefined => {
	const filePath = decodedPath(relativePath);
	const bundle = isBundlePath(filePath ?? relativePath);

	if (filePath === undefined || !files.has(filePath)) {
		if (!bundle) {
			return;
		}
		setStaticFilesHeaders(c.env.incoming, c.env.outgoing);
		return c.body(null, 404, { 'Cache-Control': 'no-cache' });
	}

	setStaticFilesHeaders(c.env.incoming, c.env.outgoing);
	send(c.env.incoming, path.join(dir, filePath), {
		maxAge: bundle ? '1y' : 0,
		immutable: bundle,
		lastModified: false,
		dotfiles: 'allow',
		index: false,
	}).pipe(c.env.outgoing);
	return RESPONSE_ALREADY_SENT;
};

httpApp.on(['GET', 'HEAD'], routePatternUnder(''), async (c, next) => {
	const url = fallbackUrlUnder(c.env.incoming.url, '');
	const response = url === undefined ? undefined : serveClientFile(c, pathnameOf(url).slice(1));
	return response ?? next();
});

if (__meteor_runtime_config__.ROOT_URL_PATH_PREFIX) {
	httpApp.on(['GET', 'HEAD'], '/favicon.ico', async (c, next) => serveClientFile(c, 'favicon.ico') ?? next());
}
