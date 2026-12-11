import jsdom from 'jsdom';
import mem from 'mem';

import { addServerUrlToIndex } from './Assets';
import { settings } from '../../settings';
import { setStaticFilesHeaders } from '../cors/cors';
import { fallbackUrlUnder, pathnameOf, routePatternUnder } from '../http/fallbackUrl';
import { httpApp } from '../http/httpServer';
import { readPrivateAssetText } from '../privateAssets';

let indexHtml: string | undefined;

function parseExtraAttributes(widgetData: string): string {
	const liveChatAdditionalScripts = settings.get<string>('Livechat_AdditionalWidgetScripts');
	const additionalClass = settings.get<string>('Livechat_WidgetLayoutClasses');

	if (liveChatAdditionalScripts == null || additionalClass == null) {
		return widgetData;
	}

	const domParser = new jsdom.JSDOM(widgetData);
	const doc = domParser.window.document;
	const head = doc.querySelector('head');
	const body = doc.querySelector('body');

	liveChatAdditionalScripts.split(',').forEach((script) => {
		const scriptElement = doc.createElement('script');
		scriptElement.src = script;
		body?.appendChild(scriptElement);
	});

	additionalClass.split(',').forEach((css) => {
		const linkElement = doc.createElement('link');
		linkElement.rel = 'stylesheet';
		linkElement.href = css;
		head?.appendChild(linkElement);
	});

	return doc.documentElement.innerHTML;
}

const memoizedParseExtraAttributes = mem(parseExtraAttributes, {
	maxAge: process.env.TEST_MODE === 'true' || process.env.TEST_MODE === 'api' ? 1 : 60000,
});

// A page that may not frame the widget gets the web client's page instead, which it may not frame either.
httpApp.all(routePatternUnder('/livechat'), async (c, next) => {
	const url = fallbackUrlUnder(c.env.incoming.url, '/livechat');
	if (url === undefined || pathnameOf(url) !== '/') {
		return next();
	}

	indexHtml ??= await readPrivateAssetText('livechat/index.html');

	const { incoming, outgoing } = c.env;
	setStaticFilesHeaders(incoming, outgoing);
	const domainWhiteListSetting = settings.get<string>('Livechat_AllowedDomainsList');
	if (incoming.headers.referer && domainWhiteListSetting.trim()) {
		const domainWhiteList = domainWhiteListSetting.split(',').map((domain) => domain.trim());
		const referer = URL.parse(incoming.headers.referer);
		if (referer?.host && !domainWhiteList.includes(referer.host)) {
			outgoing.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
			return next();
		}
		outgoing.setHeader('Content-Security-Policy', `frame-ancestors ${referer?.protocol}//${referer?.host}`);
	} else {
		// TODO need to remove inline scripts from this route to be able to enable CSP here as well
		outgoing.removeHeader('Content-Security-Policy');
	}

	return c.body(memoizedParseExtraAttributes(addServerUrlToIndex(indexHtml)), 200, { 'Content-Type': 'text/html; charset=utf-8' });
});
