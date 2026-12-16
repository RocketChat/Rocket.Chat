import { RESPONSE_ALREADY_SENT } from '@rocket.chat/http-router';

import { handleBrowserVersionCheck } from '../../routes/avatar/middlewares/browserVersion';
import { setStaticFilesHeaders } from '../cors/cors';
import { fallbackUrlUnder, pathnameOf } from '../http/fallbackUrl';
import { setPageRoute } from '../http/httpServer';
import { bodyHtml, headHtml, injectionsRevision } from './inject';
import { runtimeConfigTag } from './runtimeConfig';

// Paths that are never the page, as Meteor's webapp decided: well-known files and the routes Meteor's packages declare.
const NOT_PAGES = ['/favicon.ico', '/robots.txt', '/voice-call-popup.html'];
const NOT_PAGE_PREFIXES = ['/_cas/', '/_saml/'];

/** Whether a path inside the `ROOT_URL` path prefix, with the prefix removed, gets the web client's page. */
export const isPageRequest = (pathname: string): boolean =>
	!NOT_PAGES.includes(pathname) && !NOT_PAGE_PREFIXES.some((prefix) => pathname.startsWith(prefix));

let rendered: { revision: number; configTag: string; html: string } | undefined;

/** The web client's page, rendered again only once an injection or the runtime config changes. */
export const renderPage = (): string => {
	const revision = injectionsRevision();
	const configTag = runtimeConfigTag();
	if (rendered?.revision !== revision || rendered.configTag !== configTag) {
		rendered = {
			revision,
			configTag,
			html: `<!DOCTYPE html>\n<html>\n<head>${headHtml()}\n</head>\n<body>\n${bodyHtml()}\n${configTag}\n</body>\n</html>`,
		};
	}
	return rendered.html;
};

setPageRoute((c) => {
	const { incoming, outgoing } = c.env;
	if (incoming.method !== 'GET' && incoming.method !== 'HEAD') {
		return;
	}
	const url = fallbackUrlUnder(incoming.url, '');
	if (url === undefined || !isPageRequest(pathnameOf(url))) {
		return;
	}

	setStaticFilesHeaders(incoming, outgoing);
	let supported = false;
	handleBrowserVersionCheck(incoming, outgoing, () => {
		supported = true;
	});
	if (!supported) {
		return RESPONSE_ALREADY_SENT;
	}
	return c.body(renderPage(), 200, { 'Content-Type': 'text/html; charset=utf-8' });
});
