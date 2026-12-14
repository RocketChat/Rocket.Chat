import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

import { RESPONSE_ALREADY_SENT } from '@rocket.chat/http-router';
import type { HttpBindings } from '@rocket.chat/http-router';
import type { Context } from 'hono';
import serveStatic from 'serve-static';

import { fallbackUrlUnder, pathnameOf, routePatternUnder } from './fallbackUrl';
import { httpApp } from './httpServer';
import { setStaticFilesHeaders } from '../cors/cors';
import { SystemLogger } from '../logger/system';

type RootContext = Context<{ Bindings: HttpBindings }>;

/**
 * The directory the web client's files are served from: `programs/client` in a server bundle, else the app's `_public/`
 * under `yarn dev`.
 */
export const clientFilesDir = (cwd = process.cwd()): string => {
	const bundled = path.resolve(cwd, '../client');
	return existsSync(bundled) ? bundled : path.resolve(cwd, '../../../../../_public');
};

const isFile = (absolutePath: string) => {
	try {
		return statSync(absolutePath).isFile();
	} catch {
		return false;
	}
};

const listFiles = (dir: string): Set<string> => {
	const files = new Set<string>();
	const walk = (relativeDir: string) => {
		for (const entry of readdirSync(path.join(dir, relativeDir), { withFileTypes: true })) {
			if (entry.name.startsWith('.')) {
				continue;
			}
			const relativePath = relativeDir ? `${relativeDir}/${entry.name}` : entry.name;
			if (entry.isDirectory()) {
				walk(relativePath);
			} else if (entry.isSymbolicLink() ? isFile(path.join(dir, relativePath)) : entry.isFile()) {
				files.add(relativePath);
			}
		}
	};
	try {
		walk('');
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
			SystemLogger.error({ msg: 'Could not list the web client files', dir, err: error });
		}
	}
	return files;
};

const dir = clientFilesDir();
const files = listFiles(dir);

const serveOptions = { index: false, redirect: false, fallthrough: false, dotfiles: 'allow', lastModified: false } as const;
const serveFile = serveStatic(dir, { ...serveOptions, maxAge: 0 });
const serveBundleFile = serveStatic(dir, { ...serveOptions, maxAge: '1y', immutable: true });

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
	const found = filePath !== undefined && files.has(filePath);
	if (!found && !bundle) {
		return;
	}

	setStaticFilesHeaders(c.env.incoming, c.env.outgoing);
	if (!found) {
		return c.body(null, 404, { 'Cache-Control': 'no-cache' });
	}

	const { incoming, outgoing } = c.env;
	const request = Object.create(incoming, { url: { value: `/${relativePath}` } });
	(bundle ? serveBundleFile : serveFile)(
		request,
		outgoing,
		(err?: NodeJS.ErrnoException & { status: number; headers?: Record<string, string> }) => {
			if (!err) {
				return;
			}
			if (err.code) {
				SystemLogger.error({ msg: 'Could not read a web client file', filePath, err });
			}
			if (outgoing.headersSent) {
				outgoing.destroy();
				return;
			}
			outgoing.writeHead(err.status, err.headers).end();
		},
	);
	return RESPONSE_ALREADY_SENT;
};

httpApp.on(['GET', 'HEAD'], [routePatternUnder(''), '/favicon.ico'], (c, next) => {
	const url = fallbackUrlUnder(c.env.incoming.url, '');
	const response = url === undefined ? undefined : serveClientFile(c, pathnameOf(url).slice(1));
	return response ?? next();
});
