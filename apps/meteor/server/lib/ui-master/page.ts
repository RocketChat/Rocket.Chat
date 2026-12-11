import { RESPONSE_ALREADY_SENT } from '@rocket.chat/http-router';

import { bodyHtml, headHtml } from './inject';
import { runtimeConfigTag } from './runtimeConfig';
import { handleBrowserVersionCheck } from '../../routes/avatar/middlewares/browserVersion';
import { setStaticFilesHeaders } from '../cors/cors';
import { fallbackUrlUnder, pathnameOf } from '../http/fallbackUrl';
import { setPageRoute } from '../http/httpServer';

// Paths that are never the page, as Meteor's webapp decided: well-known files and the routes Meteor's packages declare.
const NOT_PAGES = ['/favicon.ico', '/robots.txt', '/app.manifest', '/voice-call-popup.html'];
const NOT_PAGE_PREFIXES = ['/_cas/', '/_saml/'];

/** Whether a path inside the `ROOT_URL` path prefix, with the prefix removed, gets the web client's page. */
export const isPageRequest = (pathname: string): boolean =>
	!NOT_PAGES.includes(pathname) && !NOT_PAGE_PREFIXES.some((prefix) => pathname.startsWith(prefix));

export const renderPage = (): string =>
	`<!DOCTYPE html>\n<html>\n<head>${headHtml()}\n</head>\n<body>\n${bodyHtml()}\n${runtimeConfigTag()}\n</body>\n</html>`;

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
