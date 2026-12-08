import crypto from 'node:crypto';

import { Inject } from 'meteor/meteorhacks:inject-initial';

import { setStaticFilesHeaders } from '../cors/cors';
import { fallbackUrlUnder, pathnameOf, routePatternUnder } from '../http/fallbackUrl';
import { httpApp } from '../http/httpServer';
import { getURL } from '../utils/getURL';

type Injection =
	| string
	| {
			content: string;
			type: 'JS' | 'CSS';
			tag: string;
	  };

const headInjections = new Map<string, Injection>();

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

let headRenderScheduled = false;

const renderHeadInjections = (): void => {
	headRenderScheduled = false;
	const injections = [...headInjections.values()].filter((injection) => !!injection);
	Inject.rawModHtml('headInjections', applyHeadInjections(injections));
};

// Changes made in the same tick share one re-render of the page head.
export const injectIntoHead = (key: string, value: Injection): void => {
	if (JSON.stringify(headInjections.get(key)) === JSON.stringify(value)) {
		return;
	}

	headInjections.set(key, value);

	if (!headRenderScheduled) {
		headRenderScheduled = true;
		setImmediate(renderHeadInjections);
	}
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
	Inject.rawBody(key, value);
};

export const applyHeadInjections = (injections: Injection[]): ((html: string) => string) => {
	if (injections.length === 0) {
		return (html: string): string => html;
	}

	const replacementHtml = `${injections
		.map((i) => {
			if (typeof i === 'string') {
				return i;
			}
			return i.content.trim().length > 0 ? i.tag : '';
		})
		.join('\n')
		.replace(/\$/g, '$$$$')}\n</head>`;

	return (html: string): string => html.replace('</head>', replacementHtml);
};
