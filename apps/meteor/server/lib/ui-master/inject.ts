import crypto from 'node:crypto';

import type { ClientPage } from '../../../lib/clientPages';
import { setStaticFilesHeaders } from '../cors/cors';
import { fallbackUrlUnder, pathnameOf, routePatternUnder } from '../http/fallbackUrl';
import { httpApp } from '../http/httpServer';
import { getURL } from '../utils/getURL';

type Injection =
	| string
	| ((page: ClientPage) => string)
	| {
			content: string;
			type: 'JS' | 'CSS';
			tag: string;
	  };

const headInjections = new Map<string, Injection>();
const bodyInjections = new Map<string, string>();
let revision = 0;

const contentTypes = {
	JS: 'application/javascript; charset=UTF-8',
	CSS: 'text/css; charset=UTF-8',
};

/** The script or stylesheet at `pathname`: the one whose key is the path, or the part of it before its first underscore. */
const fileInjectionAt = (pathname: string) => {
	let decodedPath: string;
	try {
		decodedPath = decodeURIComponent(pathname);
	} catch {
		return;
	}

	const injection = headInjections.get(decodedPath.replace(/^\//, '').split('_')[0]);
	return typeof injection === 'object' ? injection : undefined;
};

httpApp.on(['GET', 'OPTIONS'], routePatternUnder(''), (c, next) => {
	const url = fallbackUrlUnder(c.env.incoming.url, '');
	const injection = url === undefined ? undefined : fileInjectionAt(pathnameOf(url));
	if (!injection) {
		return next();
	}

	setStaticFilesHeaders(c.env.incoming, c.env.outgoing);
	return c.body(injection.content, 200, {
		'Content-Type': contentTypes[injection.type],
		'Cache-Control': 'public, max-age=31536000',
		'Content-Length': String(Buffer.byteLength(injection.content)),
	});
});

export const injectIntoHead = (key: string, value: Injection): void => {
	headInjections.set(key, value);
	revision += 1;
};

export const addScript = (key: string, content: string): void => {
	if (/_/.test(key)) {
		throw new Error('inject.js > addScript - key cannot contain "_" (underscore)');
	}

	if (!content.trim()) {
		injectIntoHead(key, '');
		return;
	}
	const currentHash = crypto.createHash('sha1').update(content).digest('hex');

	injectIntoHead(key, {
		type: 'JS',
		tag: `<script id="${key}" type="text/javascript" src="${`${getURL(key)}_${currentHash}.js`}"></script>`,
		content,
	});
};

export const addStyle = (key: string, content: string): void => {
	if (/_/.test(key)) {
		throw new Error('inject.js > addStyle - key cannot contain "_" (underscore)');
	}

	if (!content.trim()) {
		injectIntoHead(key, '');
		return;
	}
	const currentHash = crypto.createHash('sha1').update(content).digest('hex');

	injectIntoHead(key, {
		type: 'CSS',
		tag: `<link id="${key}" rel="stylesheet" type="text/css" href="${`${getURL(key)}_${currentHash}.css`}">`,
		content,
	});
};

export const injectIntoBody = (key: string, value: string): void => {
	bodyInjections.set(key, value);
	revision += 1;
};

/** A number that changes whenever the head or the body is injected into. */
export const injectionsRevision = (): number => revision;

/** What the head of `page` holds, in the order its keys were first injected; an asset with no content is left out. */
export const headHtml = (page: ClientPage): string =>
	[...headInjections.values()]
		.filter((injection) => !!injection)
		.map((injection) => {
			if (typeof injection === 'string') {
				return injection;
			}
			if (typeof injection === 'function') {
				return injection(page);
			}
			return injection.content.trim().length > 0 ? injection.tag : '';
		})
		.join('\n');

/** What the page's body opens with, in the order its keys were first injected. */
export const bodyHtml = (): string => [...bodyInjections.values()].map((body) => `${body}\n`).join('');
