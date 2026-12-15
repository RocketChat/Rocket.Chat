import { STATUS_CODES } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { finished } from 'node:stream';

import { RESPONSE_ALREADY_SENT } from '@hono/node-server/utils/response';
import { tryDecodeURI } from 'hono/utils/url';

import type { RootApp, RootMiddleware } from '../server';

type MountedRequest = IncomingMessage & { originalUrl?: string };

type ConnectHandler = (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => unknown;

type MountOptions = {
	/** The path every request must start with, `''` for none. It is never part of the `req.url` the handler sees. */
	prefix: string;
} & (
	| {
			/** Where the handler is mounted: it sees `req.url` relative to this path. */
			path: string;
	  }
	| {
			/** The paths an app that declares its own routes serves: it sees them in `req.url`. */
			paths: string[];
	  }
);

const withoutTrailingSlash = (path: string): string => {
	let end = path.length;
	while (path[end - 1] === '/') {
		end--;
	}
	return path.slice(0, end);
};

const pathSegments = (path: string): string[] => {
	const segments = path.split('/');
	while (segments[0] === '') {
		segments.shift();
	}
	return segments;
};

const parseUrl = (url: string): URL | undefined => {
	try {
		return new URL(url, 'http://localhost');
	} catch {
		return undefined;
	}
};

const withoutPrefix = (url: string, prefix: string): string | undefined => {
	if (!prefix) {
		return url;
	}

	const parsed = parseUrl(url);
	if (!parsed) {
		return undefined;
	}

	const prefixSegments = pathSegments(prefix);
	const segments = pathSegments(parsed.pathname);
	if (prefixSegments.length > segments.length || prefixSegments.some((segment, i) => segment !== segments[i])) {
		return undefined;
	}

	return `/${segments.slice(prefixSegments.length).join('/')}${parsed.search}`;
};

// Hono routes match the request path decoded as its `getPath` decodes it, which leaves `%25` encoded.
export const routePattern = (prefix: string, path: string): string => `${tryDecodeURI(`${prefix}${path}`.replaceAll('%25', '%2525'))}/*`;

// case-sensitive, as Hono's route patterns are
const isUnderMountPath = (pathname: string, mountPath: string): boolean => {
	const boundary = pathname[mountPath.length];
	return pathname.startsWith(mountPath) && (boundary === undefined || boundary === '/');
};

const withoutMountPath = (url: string, mountPath: string): string | undefined => {
	if (!mountPath) {
		return url;
	}

	const [pathname] = url.split('?', 1);
	if (!isUnderMountPath(pathname, mountPath)) {
		return undefined;
	}

	const rest = url.slice(mountPath.length);
	return rest.startsWith('/') ? rest : `/${rest}`;
};

const isPromiseLike = (value: unknown): value is PromiseLike<unknown> =>
	typeof value === 'object' && value !== null && typeof (value as PromiseLike<unknown>).then === 'function';

const isHandOnSignal = (err: unknown): boolean => err === 'route' || err === 'router';

const errorStatus = (value: unknown): number | undefined => (typeof value === 'number' && value >= 400 && value < 600 ? value : undefined);

const HTML_ESCAPES: Record<string, string> = { '"': '&quot;', '&': '&amp;', "'": '&#39;', '<': '&lt;', '>': '&gt;' };

const escapeHtml = (text: string): string => text.replace(/["&'<>]/g, (char) => HTML_ESCAPES[char] ?? char);

const htmlErrorDocument = (message: string): string =>
	'<!DOCTYPE html>\n' +
	'<html lang="en">\n' +
	'<head>\n' +
	'<meta charset="utf-8">\n' +
	'<title>Error</title>\n' +
	'</head>\n' +
	'<body>\n' +
	`<pre>${escapeHtml(message).replaceAll('\n', '<br>').replaceAll('  ', ' &nbsp;')}</pre>\n` +
	'</body>\n' +
	'</html>\n';

type ErrorDetails = { status?: unknown; statusCode?: unknown; headers?: unknown; stack?: unknown; toString?: unknown };

const errorDetails = (err: unknown): ErrorDetails => Object(err) as ErrorDetails;

const errorMessage = (err: unknown): string | undefined => {
	const { stack, toString } = errorDetails(err);
	if (typeof stack === 'string' && stack) {
		return stack;
	}
	return typeof toString === 'function' ? String(toString.call(err)) : undefined;
};

const runtimeEnv = (): string => process.env.NODE_ENV || 'production';

const logError = (err: unknown): void => {
	if (runtimeEnv() !== 'test') {
		console.error(errorMessage(err) ?? Object.prototype.toString.call(err));
	}
};

/**
 * Answers a failed request with an HTML error page carrying the error's status, or cuts the connection when the
 * response has started but not ended. Error details are shown only when `NODE_ENV` names another environment than
 * production.
 */
const sendError = (req: IncomingMessage, res: ServerResponse, err: unknown): void => {
	logError(err);

	const details = errorDetails(err);

	const statusFromError = errorStatus(details.status) ?? errorStatus(details.statusCode);
	const status = statusFromError ?? errorStatus(res.statusCode) ?? 500;
	const headers = statusFromError !== undefined && typeof details.headers === 'object' && details.headers ? details.headers : {};
	const body = htmlErrorDocument((runtimeEnv() !== 'production' && errorMessage(err)) || STATUS_CODES[status] || '');

	const write = () => {
		if (res.writableEnded) {
			return;
		}
		if (res.headersSent) {
			req.socket.destroy();
			return;
		}

		res.statusCode = status;
		if (req.httpVersionMajor < 2) {
			res.statusMessage = STATUS_CODES[status] ?? '';
		}
		res.removeHeader('Content-Encoding');
		res.removeHeader('Content-Language');
		res.removeHeader('Content-Range');
		for (const [name, value] of Object.entries(headers)) {
			res.setHeader(name, value);
		}
		res.setHeader('Content-Security-Policy', "default-src 'none'");
		res.setHeader('X-Content-Type-Options', 'nosniff');
		res.setHeader('Content-Type', 'text/html; charset=utf-8');
		res.setHeader('Content-Length', Buffer.byteLength(body, 'utf8'));
		res.end(body);
	};

	if (res.headersSent || (req.complete && !req.readable)) {
		write();
		return;
	}
	req.unpipe();
	finished(req, write);
	req.resume();
};

const mountedHandler =
	(handler: ConnectHandler, prefix: string, mountPath: string): RootMiddleware =>
	async (c, next) => {
		const incoming: MountedRequest = c.env.incoming;
		const { outgoing } = c.env;
		const originalUrl = incoming.url ?? '/';

		// mounted handlers serve origin-form requests only
		if (!originalUrl.startsWith('/')) {
			return next();
		}

		const strippedUrl = withoutPrefix(originalUrl, prefix);
		const url = strippedUrl === undefined ? undefined : withoutMountPath(strippedUrl, mountPath);
		if (url === undefined) {
			return next();
		}

		incoming.originalUrl ??= originalUrl;
		incoming.url = url;

		const handedOn = await new Promise<boolean>((resolve) => {
			let outcome: 'pending' | 'answered' | 'handedOn' = 'pending';

			const answered = () => {
				if (outcome === 'pending') {
					outcome = 'answered';
					resolve(false);
				}
			};
			outgoing.once('finish', answered);
			outgoing.once('close', answered);

			const done = (err?: unknown) => {
				outgoing.off('finish', answered);
				outgoing.off('close', answered);

				if (outcome === 'handedOn') {
					if (err && !isHandOnSignal(err)) {
						logError(err);
					}
					return;
				}

				if (err && !isHandOnSignal(err)) {
					sendError(incoming, outgoing, err);
					answered();
					return;
				}

				if (outgoing.headersSent) {
					answered();
					return;
				}

				outcome = 'handedOn';
				incoming.url = originalUrl;
				resolve(true);
			};

			try {
				const result = handler(incoming, outgoing, done);
				if (isPromiseLike(result)) {
					result.then(undefined, (err: unknown) => done(err || new Error('Rejected promise')));
				}
			} catch (err) {
				done(err);
			}
		});

		if (handedOn) {
			return next();
		}
		return RESPONSE_ALREADY_SENT;
	};

/**
 * Serves a Node request handler, or an Express app, from `app` under `prefix`. A handler mounted at `path` sees
 * `req.url` relative to it; an app given `paths` sees them in `req.url`. Either gets `req.originalUrl` as received,
 * hands a request on with its URL unchanged, and answers an error page when it throws, rejects or passes an error on
 * before its response has started.
 * Requests outside `prefix` and those paths never reach it.
 */
export const mountNodeHandler = (app: RootApp, handler: ConnectHandler, options: MountOptions): void => {
	const mountPath = 'path' in options ? withoutTrailingSlash(options.path) : '';
	const servedPaths = 'path' in options ? [mountPath] : options.paths.map(withoutTrailingSlash);
	if (servedPaths.length === 0 || servedPaths.some((path) => !path)) {
		throw new Error('A mounted handler must be given the paths it serves');
	}
	if (servedPaths.some((path) => !path.startsWith('/'))) {
		throw new Error('A mounted handler must be given paths that start with a slash');
	}
	if (servedPaths.some((path, i) => servedPaths.some((other, j) => i !== j && (other === path || other.startsWith(`${path}/`))))) {
		throw new Error('A mounted handler must not be given paths that overlap');
	}

	const prefix = withoutTrailingSlash(options.prefix);
	const middleware = mountedHandler(handler, prefix, mountPath);
	for (const path of servedPaths) {
		app.use(routePattern(prefix, path), middleware);
	}
};
