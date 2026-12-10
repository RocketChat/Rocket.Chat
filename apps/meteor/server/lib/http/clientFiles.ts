import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';

import type { HttpBindings } from '@rocket.chat/http-router';
import type { Context } from 'hono';

import { fallbackUrlUnder, pathnameOf, routePatternUnder } from './fallbackUrl';
import { httpApp } from './httpServer';
import { getMimeTypeFromFileName } from '../../../lib/mimeTypes';
import { setStaticFilesHeaders } from '../cors/cors';

type RootContext = Context<{ Bindings: HttpBindings }>;

/**
 * The directory the web client's files are served from: `programs/client` in a server bundle, else the app's `public/`
 * when run by `meteor run`.
 */
export const clientFilesDir = (cwd = process.cwd()): string => {
	// the server starts from `programs/server`, in a bundle and under `.meteor/local/build` alike
	const bundled = path.resolve(cwd, '../client');
	return existsSync(bundled) ? bundled : path.resolve(cwd, '../../../../../public');
};

const listFiles = (dir: string): Set<string> => {
	try {
		return new Set(
			readdirSync(dir, { recursive: true, encoding: 'utf8' })
				.filter((name) => statSync(path.join(dir, name)).isFile())
				.map((name) => name.split(path.sep).join('/')),
		);
	} catch {
		return new Set();
	}
};

const dir = clientFilesDir();
const files = listFiles(dir);

const isBundlePath = (relativePath: string) => /^bundle(\/|$)/i.test(relativePath);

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

const contentType = (filePath: string) => {
	const type = getMimeTypeFromFileName(filePath);
	return /^text\/|^application\/(javascript|json)$/.test(type) ? `${type}; charset=UTF-8` : type;
};

const httpDate = (value: string | undefined) => Date.parse(value ?? '');

const isFresh = (c: RootContext, etag: string, lastModified: string) => {
	if (/(?:^|,)\s*no-cache\s*(?:,|$)/.test(c.req.header('cache-control') ?? '')) {
		return false;
	}

	const noneMatch = c.req.header('if-none-match');
	if (noneMatch) {
		const weakTag = (tag: string) => tag.trim().replace(/^W\//, '');
		return noneMatch.trim() === '*' || noneMatch.split(',').some((tag) => weakTag(tag) === weakTag(etag));
	}

	return httpDate(lastModified) <= httpDate(c.req.header('if-modified-since'));
};

/** The single byte range asked for: `undefined` to send the whole file, `null` when it lies past the end. */
const byteRange = (c: RootContext, etag: string, lastModified: string, size: number) => {
	const match = /^bytes=(\d*)-(\d*)$/.exec(c.req.header('range') ?? '');
	if (!match || (!match[1] && !match[2])) {
		return;
	}

	const ifRange = c.req.header('if-range');
	if (ifRange && (ifRange.includes('"') ? ifRange !== etag : httpDate(lastModified) > httpDate(ifRange))) {
		return;
	}

	const start = match[1] ? Number(match[1]) : Math.max(size - Number(match[2]), 0);
	const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
	return start > end || start >= size ? null : { start, end };
};

/**
 * Answers with the client file at `relativePath` (as received, percent-encoded), or `undefined` when the client has no
 * such file. A file missing under `bundle/` is a 404, so a chunk missing from the build fails to load instead of being
 * cached for good as the page.
 */
export const serveClientFile = async (c: RootContext, relativePath: string): Promise<Response | undefined> => {
	const filePath = decodedPath(relativePath);
	const bundle = isBundlePath(relativePath);

	if (filePath === undefined || !files.has(filePath)) {
		if (!bundle) {
			return;
		}
		setStaticFilesHeaders(c.env.incoming, c.env.outgoing);
		return c.body(null, 404, { 'Cache-Control': 'no-cache' });
	}

	const absolutePath = path.join(dir, filePath);
	const { size, mtime } = await stat(absolutePath);
	const etag = `W/"${size.toString(16)}-${mtime.getTime().toString(16)}"`;
	const lastModified = mtime.toUTCString();

	setStaticFilesHeaders(c.env.incoming, c.env.outgoing);
	c.header('Cache-Control', bundle ? 'public, max-age=31536000, immutable' : 'public, max-age=0');
	c.header('ETag', etag);
	c.header('Last-Modified', lastModified);
	c.header('Accept-Ranges', 'bytes');

	if (isFresh(c, etag, lastModified)) {
		return c.body(null, 304);
	}

	const range = byteRange(c, etag, lastModified, size);
	if (range === null) {
		return c.body(null, 416, { 'Content-Range': `bytes */${size}` });
	}

	const { start, end } = range ?? { start: 0, end: size - 1 };
	c.header('Content-Type', contentType(filePath));
	c.header('Content-Length', String(end - start + 1));
	if (range) {
		c.header('Content-Range', `bytes ${start}-${end}/${size}`);
	}

	const status = range ? 206 : 200;
	if (c.req.method === 'HEAD' || size === 0) {
		return c.body(null, status);
	}
	return c.body(Readable.toWeb(createReadStream(absolutePath, { start, end })) as ReadableStream, status);
};

httpApp.on(['GET', 'HEAD'], routePatternUnder(''), async (c, next) => {
	const url = fallbackUrlUnder(c.env.incoming.url, '');
	const response = url === undefined ? undefined : await serveClientFile(c, pathnameOf(url).slice(1));
	return response ?? next();
});
