import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it, mock } from 'node:test';

import { createNodeServer, createRootApp } from '@rocket.chat/http-router';
import type { HttpBindings } from '@rocket.chat/http-router';
import { expect } from 'chai';
import type { Context } from 'hono';

type PageRoute = (c: Context<{ Bindings: HttpBindings }>) => Response | undefined;

describe('page', () => {
	let page: typeof import('./page');
	let server: http.Server;
	let revision = 0;
	let configTag = '<script>config</script>';
	let headRenders = 0;

	before(async () => {
		mock.module('../rootUrl', { exports: { getRootUrlPathPrefix: () => '/chat' } });
		let pageRoute: PageRoute = () => undefined;
		const httpApp = createRootApp();
		httpApp.notFound((c) => pageRoute(c) ?? c.text('fallback', 404));
		const setPageRoute = (route: PageRoute) => {
			pageRoute = route;
		};
		mock.module('../http/httpServer', { exports: { setPageRoute } });
		mock.module('./inject', {
			exports: {
				headHtml: (name: string) => {
					headRenders += 1;
					return `<title>${revision}</title>${name === 'index.html' ? '' : name}`;
				},
				bodyHtml: () => '<div id="react-root"></div>\n',
				injectionsRevision: () => revision,
			},
		});
		mock.module('./runtimeConfig', { exports: { runtimeConfigTag: () => configTag } });
		mock.module('../cors/cors', {
			exports: {
				setStaticFilesHeaders: (_req: http.IncomingMessage, res: http.ServerResponse) => res.setHeader('Access-Control-Allow-Origin', '*'),
			},
		});
		mock.module('../utils/getURL', { exports: { getURL: (path: string) => `/chat${path}` } });
		page = await import('./page');
		mock.restoreAll();

		server = createNodeServer(httpApp);
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	});

	after(() => {
		server.close();
	});

	const request = (target: string, { method = 'GET', cookie }: { method?: string; cookie?: string } = {}) =>
		new Promise<{ status?: number; headers: http.IncomingHttpHeaders; body: string }>((resolve, reject) => {
			const { port } = server.address() as AddressInfo;
			http
				.request({ host: '127.0.0.1', port, path: target, method, headers: cookie ? { cookie } : {} }, (res) => {
					let body = '';
					res.setEncoding('utf8');
					res.on('data', (chunk) => {
						body += chunk;
					});
					res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
				})
				.on('error', reject)
				.end();
		});

	it('renders the head, the body and then the runtime config', () => {
		expect(page.renderPage('index.html')).to.equal(
			'<!DOCTYPE html>\n<html>\n<head><title>0</title>\n</head>\n<body>\n<div id="react-root"></div>\n\n<script>config</script>\n</body>\n</html>',
		);
	});

	it('renders again only once an injection or the runtime config changes', () => {
		const first = page.renderPage('index.html');
		const rendersBefore = headRenders;
		expect(page.renderPage('index.html')).to.equal(first);
		expect(headRenders).to.equal(rendersBefore);

		revision = 1;
		expect(page.renderPage('index.html')).to.include('<title>1</title>');

		configTag = '<script>other</script>';
		expect(page.renderPage('index.html')).to.include('<script>other</script>');
		expect(headRenders).to.equal(rendersBefore + 2);

		revision = 0;
		configTag = '<script>config</script>';
	});

	it('gives the page for any path but the well-known files', () => {
		expect(page.isPageRequest('/')).to.equal(true);
		expect(page.isPageRequest('/home')).to.equal(true);
		expect(page.isPageRequest('/channel/general')).to.equal(true);
		for (const path of ['/favicon.ico', '/robots.txt', '/voice-call-popup.html']) {
			expect(page.isPageRequest(path), path).to.equal(false);
		}
	});

	it('answers GET and HEAD under the path prefix with the page', async () => {
		const res = await request('/chat/home');
		expect(res.status).to.equal(200);
		expect(res.headers['content-type']).to.equal('text/html; charset=utf-8');
		expect(res.headers['access-control-allow-origin']).to.equal('*');
		expect(res.body).to.equal(page.renderPage('index.html'));

		const head = await request('/chat/home', { method: 'HEAD' });
		expect(head.status).to.equal(200);
		expect(head.body).to.equal('');
	});

	it('answers the conference window with its own page, and keeps both pages rendered', async () => {
		const conference = await request('/chat/conference-window/abc?rid=1');
		expect(conference.status).to.equal(200);
		expect(conference.body).to.include('conference.html');
		expect((await request('/chat/conference/abc')).body).to.equal(page.renderPage('index.html'));

		const rendersBefore = headRenders;
		await request('/chat/conference-window');
		await request('/chat/home');
		expect(headRenders).to.equal(rendersBefore);
	});

	it('hands on other methods, paths outside the prefix and paths that are not the page', async () => {
		for (const [method, target] of [
			['POST', '/chat/home'],
			['GET', '/home'],
			['GET', '/chat/robots.txt'],
		]) {
			expect((await request(target, { method })).body, `${method} ${target}`).to.equal('fallback');
		}
	});

	it('answers an unsupported browser with the not-supported page, unless it chose to proceed', async () => {
		const forced = await request('/chat/home', { cookie: 'browser_version_check=force' });
		expect(forced.status).to.equal(200);
		expect(forced.body).to.include('Browser not supported');

		const bypassed = await request('/chat/home', { cookie: 'browser_version_check=bypass' });
		expect(bypassed.body).to.equal(page.renderPage('index.html'));
	});
});
