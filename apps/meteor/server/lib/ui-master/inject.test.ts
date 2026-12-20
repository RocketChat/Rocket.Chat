import { beforeEach, describe, it, mock } from 'node:test';

import { createRootApp } from '@rocket.chat/http-router';
import type { RootApp } from '@rocket.chat/http-router';
import { expect } from 'chai';
import sinon from 'sinon';

const setStaticFilesHeaders = sinon.stub();

let httpApp: RootApp;

const loadInject = (): typeof import('./inject') => {
	httpApp = createRootApp();
	httpApp.notFound((c) => c.text('fallback', 404));
	Object.assign(globalThis, { __meteor_runtime_config__: { ROOT_URL_PATH_PREFIX: '/chat' } });
	mock.module('../http/httpServer', { exports: { httpApp } });
	mock.module('../cors/cors', { exports: { setStaticFilesHeaders } });
	mock.module('../utils/getURL', { exports: { getURL: (path: string) => `/chat/${path}` } });
	delete require.cache[require.resolve('./inject')];
	// oxlint-disable-next-line @typescript-eslint/no-require-imports
	const inject = require('./inject');
	mock.restoreAll();
	return inject;
};

describe('ui-master inject', () => {
	let inject: ReturnType<typeof loadInject>;

	beforeEach(() => {
		setStaticFilesHeaders.reset();
		inject = loadInject();
	});

	describe('headHtml', () => {
		it('should list the injections in the order their keys were first injected', () => {
			inject.injectIntoHead('a', '<meta name="a">');
			inject.injectIntoHead('b', '<meta name="b">');
			inject.injectIntoHead('a', '<meta name="a2">');

			expect(inject.headHtml()).to.equal('<meta name="a2">\n<meta name="b">');
		});

		it('should leave out keys set to an empty string', () => {
			inject.injectIntoHead('a', '<meta name="a">');
			inject.injectIntoHead('empty', '');

			expect(inject.headHtml()).to.equal('<meta name="a">');
		});

		it('should keep strings as they are and give the tags of assets, empty for an asset with no content', () => {
			inject.injectIntoHead('title', '<title>$1 & $$</title>');
			inject.injectIntoHead('js', { type: 'JS', tag: '<script src="/a.js"></script>', content: 'alert(1)' });
			inject.injectIntoHead('css', { type: 'CSS', tag: '<link href="/b.css">', content: '  ' });

			expect(inject.headHtml()).to.equal('<title>$1 & $$</title>\n<script src="/a.js"></script>\n');
		});
	});

	describe('injectionsRevision', () => {
		it('should change on every injection into the head or the body', () => {
			const start = inject.injectionsRevision();
			inject.injectIntoHead('a', '<meta name="a">');
			const afterHead = inject.injectionsRevision();
			inject.injectIntoBody('b', '<div></div>');

			expect(afterHead).to.not.equal(start);
			expect(inject.injectionsRevision()).to.not.equal(afterHead);
		});
	});

	describe('bodyHtml', () => {
		it('should list the injections in the order their keys were first injected, each on its own line', () => {
			inject.injectIntoBody('a', '<div id="a"></div>');
			inject.injectIntoBody('b', '<div id="b"></div>');
			inject.injectIntoBody('a', '<div id="a2"></div>');

			expect(inject.bodyHtml()).to.equal('<div id="a2"></div>\n<div id="b"></div>\n');
		});
	});

	describe('addStyle', () => {
		const send = async (target: string, method = 'GET') => {
			const env = { incoming: { url: target }, outgoing: {} };
			return { res: await httpApp.request(target, { method }, env), env };
		};

		it('should link the stylesheet in the head and serve its content at the hashed path', async () => {
			inject.addStyle('theme', 'body { content: "é"; }');

			const html = inject.headHtml();
			const href = html.match(/href="([^"]+)"/)?.[1];
			expect(href).to.match(/^\/chat\/theme_[0-9a-f]{40}\.css$/);

			const { res, env } = await send(href as string);

			expect(res.status).to.equal(200);
			expect(res.headers.get('Content-Type')).to.equal('text/css; charset=UTF-8');
			expect(res.headers.get('Cache-Control')).to.equal('public, max-age=31536000');
			expect(res.headers.get('Content-Length')).to.equal(String(Buffer.byteLength('body { content: "é"; }')));
			expect(await res.text()).to.equal('body { content: "é"; }');
			expect(setStaticFilesHeaders.calledOnceWithExactly(env.incoming, env.outgoing)).to.equal(true);
		});

		it('should serve the current content at the bare key and under any suffix after an underscore, for GET, HEAD and OPTIONS, up to a query or fragment', async () => {
			inject.addStyle('theme', 'body {}');

			for (const [method, target] of [
				['GET', '/chat/theme_0000.css'],
				['HEAD', '/chat/theme_0000.css'],
				['OPTIONS', '/chat/theme_0000.css'],
				['GET', '/chat/theme'],
				['GET', '/chat/theme_a/b/c.css?x=1'],
				['GET', '/chat/th%65me_0000.css'],
				['GET', '/chat/theme#x'],
			]) {
				const { res } = await send(target, method);
				expect(res.status, `${method} ${target}`).to.equal(200);
			}
		});

		it('should hand on other methods, other paths, requests outside the prefix or not in origin form, and keys without a file', async () => {
			inject.addStyle('theme', 'body {}');
			inject.addStyle('empty', ' ');
			inject.injectIntoHead('meta', '<meta name="a">');

			const handedOn = [
				['POST', '/chat/theme_0000.css'],
				['GET', '/chat/other_0000.css'],
				['GET', '/theme_0000.css'],
				['GET', '/ch%61t/theme_0000.css'],
				['GET', 'http://localhost/chat/theme_0000.css'],
				['GET', '/chat/empty_0000.css'],
				['GET', '/chat/meta_0000.css'],
				['GET', '/chat/theme%E0_0000.css'],
			];
			for (const [method, target] of handedOn) {
				const { res } = await send(target, method);
				expect(await res.text(), `${method} ${target}`).to.equal('fallback');
			}
			expect(setStaticFilesHeaders.called).to.equal(false);
		});
	});
	describe('addScript', () => {
		const send = async (target: string, method = 'GET') => {
			const env = { incoming: { url: target }, outgoing: {} };
			return { res: await httpApp.request(target, { method }, env), env };
		};

		it('should link the script in the head and serve multi-byte UTF-8 content with exact Content-Length', async () => {
			const scriptContent = 'console.log("Hello, 🌍! Café au lait — Привет");';
			inject.addScript('analytics', scriptContent);
			await nextTick();

			const html = headHtml();
			const src = html.match(/src="([^"]+)"/)?.[1];
			expect(src).to.match(/^\/chat\/analytics_[0-9a-f]{40}\.js$/);

			const { res, env } = await send(src as string);

			expect(res.status).to.equal(200);
			expect(res.headers.get('Content-Type')).to.equal('application/javascript; charset=UTF-8');
			expect(res.headers.get('Cache-Control')).to.equal('public, max-age=31536000');
			expect(res.headers.get('Content-Length')).to.equal(String(Buffer.byteLength(scriptContent)));
			expect(await res.text()).to.equal(scriptContent);
			expect(setStaticFilesHeaders.calledOnceWithExactly(env.incoming, env.outgoing)).to.equal(true);
		});
	});

	describe('applyHeadInjections', () => {
		it('should return the html unchanged when there are no injections', () => {
			expect(inject.applyHeadInjections([])('<head></head>')).to.equal('<head></head>');
		});

		it('should insert strings and the tags of non-empty assets before </head>', () => {
			const apply = inject.applyHeadInjections([
				'<title>$1 & $$</title>',
				{ type: 'JS', tag: '<script src="/a.js"></script>', content: 'alert(1)' },
				{ type: 'CSS', tag: '<link href="/b.css">', content: '  ' },
			]);

			expect(apply('<head></head>')).to.equal('<head><title>$1 & $$</title>\n<script src="/a.js"></script>\n\n</head>');
		});
	});
});
