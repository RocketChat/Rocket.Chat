import { RESPONSE_ALREADY_SENT } from '@rocket.chat/http-router';

import type { ClientPage } from '../../../lib/clientPages';
import { clientPageAt } from '../../../lib/clientPages';
import { handleBrowserVersionCheck } from '../../routes/avatar/middlewares/browserVersion';
import { setStaticFilesHeaders } from '../cors/cors';
import { fallbackUrlUnder, pathnameOf } from '../http/fallbackUrl';
import { setPageRoute } from '../http/httpServer';
import { bodyHtml, headHtml, injectionsRevision } from './inject';
import { runtimeConfigTag } from './runtimeConfig';

// Well-known files that are never the page, as Meteor's webapp decided.
const NOT_PAGES = ['/favicon.ico', '/robots.txt', '/voice-call-popup.html'];

/** Whether a path inside the `ROOT_URL` path prefix, with the prefix removed, gets the web client's page. */
export const isPageRequest = (pathname: string): boolean => !NOT_PAGES.includes(pathname);

const renderedPages = new Map<ClientPage, { revision: number; configTag: string; html: string }>();

/** One of the web client's pages, rendered again only once an injection or the runtime config changes. */
export const renderPage = (page: ClientPage): string => {
	const revision = injectionsRevision();
	const configTag = runtimeConfigTag();
	let rendered = renderedPages.get(page);
	if (rendered?.revision !== revision || rendered.configTag !== configTag) {
		rendered = {
			revision,
			configTag,
			html: `<!DOCTYPE html>\n<html>\n<head>${headHtml(page)}\n</head>\n<body>\n${bodyHtml()}\n${configTag}\n</body>\n</html>`,
		};
		renderedPages.set(page, rendered);
	}
	return rendered.html;
};

setPageRoute((c) => {
	const { incoming, outgoing } = c.env;
	if (incoming.method !== 'GET' && incoming.method !== 'HEAD') {
		return;
	}
	const url = fallbackUrlUnder(incoming.url, '');
	if (url === undefined) {
		return;
	}
	const pathname = pathnameOf(url);
	if (!isPageRequest(pathname)) {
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
	return c.body(renderPage(clientPageAt(pathname)), 200, { 'Content-Type': 'text/html; charset=utf-8' });
});
