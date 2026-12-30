import { getRootUrlPathPrefix } from '../rootUrl';

const PATHS_SERVED_OUTSIDE_PREFIX = ['/favicon.ico', '/robots.txt'];

const decodedPath = (path: string): string => {
	try {
		return decodeURI(path);
	} catch {
		return path;
	}
};

/** The path of a request target, up to its query string or fragment. */
export const pathnameOf = (url: string): string => url.split(/[?#]/, 1)[0];

/** The query parameters of a request target, none when it has no query string. */
export const searchParamsOf = (url: string): URLSearchParams => new URLSearchParams(url.split('#', 1)[0].slice(pathnameOf(url).length));

/**
 * The root app route pattern for every path under `mountPath` (`''` for none) inside the `ROOT_URL` path prefix. Hono
 * matches the decoded request path, so a percent-encoded prefix is decoded.
 */
export const routePatternUnder = (mountPath: string, prefix = getRootUrlPathPrefix()): string =>
	`${decodedPath(`${prefix}${mountPath}`)}/*`;

const pathSegments = (path: string): string[] => {
	const segments = path.split('/');
	while (segments[0] === '') {
		segments.shift();
	}
	return segments;
};

const urlWithoutPrefix = (url: string, prefix: string): string | undefined => {
	if (!prefix) {
		return url;
	}

	const { pathname, search } = new URL(url, 'http://localhost');
	const prefixSegments = pathSegments(prefix);
	const segments = pathSegments(pathname);
	if (prefixSegments.length <= segments.length && prefixSegments.every((segment, i) => segment === segments[i])) {
		return `/${segments.slice(prefixSegments.length).join('/')}${search}`;
	}

	return PATHS_SERVED_OUTSIDE_PREFIX.includes(pathname) ? url : undefined;
};

/**
 * The URL Meteor's fallback would give a handler it mounted at `mountPath` (`''` for none), relative to that path; or
 * `undefined` when the fallback would not reach that handler with this request target: one that is not a path, one
 * outside the `ROOT_URL` path prefix, or one whose path, as received, is not under `mountPath`.
 */
export const fallbackUrlUnder = (target: string | undefined, mountPath: string, prefix = getRootUrlPathPrefix()): string | undefined => {
	if (!target?.startsWith('/')) {
		return;
	}

	let url: string | undefined;
	try {
		url = urlWithoutPrefix(target, prefix);
	} catch {
		return;
	}
	if (url === undefined) {
		return;
	}

	const pathname = pathnameOf(url);
	if (pathname !== mountPath && !pathname.startsWith(`${mountPath}/`)) {
		return;
	}

	const rest = url.slice(mountPath.length);
	return rest.startsWith('/') ? rest : `/${rest}`;
};
