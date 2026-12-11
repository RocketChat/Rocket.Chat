import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it, mock } from 'node:test';

import { createNodeServer, createRootApp } from '@rocket.chat/http-router';
import { expect } from 'chai';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-client-files-'));
const clientDir = path.join(root, 'client');
const serverDir = path.join(root, 'server');

const writeFile = (relativePath: string, content: string) => {
	fs.mkdirSync(path.dirname(path.join(root, relativePath)), { recursive: true });
	fs.writeFileSync(path.join(root, relativePath), content);
};

let clientFiles: typeof import('./clientFiles');
let cors: typeof import('../cors/cors');
let SystemLogger: typeof import('../logger/system').SystemLogger;
let server: http.Server;

describe('clientFiles', () => {
	before(async () => {
		writeFile('client/file.txt', 'hello world');
		writeFile('client/deleted.txt', 'gone');
		writeFile('client/a%20b.txt', 'percent');
		writeFile('client/a b.txt', 'space');
		writeFile('client/sub/nested.txt', 'nested');
		writeFile('client/favicon.ico', 'icon');
		writeFile('client/bundle/chunk-abc.js', 'export {};');
		writeFile('client/.DS_Store', 'hidden');
		writeFile('client/.hidden/file.txt', 'hidden');
		writeFile('secret.txt', 'secret');
		fs.symlinkSync(path.join(root, 'nowhere.txt'), path.join(clientDir, 'broken.txt'));
		fs.symlinkSync(root, path.join(clientDir, 'outside'));
		fs.mkdirSync(serverDir);

		Object.assign(globalThis, { __meteor_runtime_config__: { ROOT_URL_PATH_PREFIX: '/chat' } });
		const httpApp = createRootApp();
		httpApp.notFound((c) => c.text('fallback'));
		mock.module('./httpServer', { exports: { httpApp } });
		mock.module(require.resolve('meteor/webapp'), {
			exports: {
				WebApp: { connectHandlers: { use: () => undefined }, categorizeRequest: () => ({}) },
				WebAppInternals: { staticFilesMiddleware: () => undefined, setInlineScriptsAllowed: () => undefined },
			},
		});
		mock.module('../../configuration/configureBoilerplate', { exports: { getWebAppHash: () => undefined } });
		mock.module('../../settings', { exports: { settings: { get: () => undefined } } });
		mock.module('../utils/getURL', { exports: { getWorkspaceURL: () => 'http://localhost' } });
		cors = await import('../cors/cors');
		({ SystemLogger } = await import('../logger/system'));
		mock.method(process, 'cwd', () => serverDir);
		clientFiles = await import('./clientFiles');
		mock.restoreAll();

		server = createNodeServer(httpApp);
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	});

	after(() => {
		server?.close();
		fs.rmSync(root, { recursive: true, force: true });
	});

	const request = (target: string, headers: http.OutgoingHttpHeaders = {}, method = 'GET') =>
		new Promise<{ status?: number; headers: http.IncomingHttpHeaders; body: string }>((resolve, reject) => {
			const { port } = server.address() as AddressInfo;
			http
				.request({ host: '127.0.0.1', port, path: target, method, headers }, (res) => {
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

	describe('clientFilesDir', () => {
		it('is the bundle client directory when it exists, else the app public directory', () => {
			expect(clientFiles.clientFilesDir(serverDir)).to.equal(clientDir);
			expect(clientFiles.clientFilesDir('/app/apps/meteor/.meteor/local/build/programs/server')).to.equal('/app/apps/meteor/_public');
		});
	});

	describe('serveClientFile', () => {
		it('also serves /favicon.ico at the host root when there is a path prefix', async () => {
			const res = await request('/favicon.ico');

			expect(res.status).to.equal(200);
			expect(res.body).to.equal('icon');
			expect((await request('/favicon.ico', {}, 'HEAD')).status).to.equal(200);
		});

		it('serves a file with its content type and ETag', async () => {
			const res = await request('/chat/file.txt');

			expect(res.status).to.equal(200);
			expect(res.body).to.equal('hello world');
			expect(res.headers).to.include({
				'content-type': 'text/plain; charset=utf-8',
				'content-length': '11',
				'cache-control': 'public, max-age=0',
				'accept-ranges': 'bytes',
			});
			expect(res.headers.etag).to.match(/^W\/".+"$/);
			expect(res.headers).to.not.have.property('last-modified');
		});

		it('answers HEAD with the headers and no body', async () => {
			const res = await request('/chat/file.txt', {}, 'HEAD');

			expect(res.status).to.equal(200);
			expect(res.headers['content-length']).to.equal('11');
			expect(res.body).to.equal('');
		});

		it('answers 304 to a matching If-None-Match', async () => {
			const { headers } = await request('/chat/file.txt');
			const res = await request('/chat/file.txt', { 'if-none-match': headers.etag });

			expect(res.status).to.equal(304);
			expect(res.body).to.equal('');
		});

		it('answers 206 to a Range request', async () => {
			const res = await request('/chat/file.txt', { range: 'bytes=0-4' });

			expect(res.status).to.equal(206);
			expect(res.body).to.equal('hello');
			expect(res.headers).to.include({ 'content-range': 'bytes 0-4/11', 'content-length': '5' });
		});

		it('answers 416 to a Range past the end of the file', async () => {
			const res = await request('/chat/file.txt', { range: 'bytes=20-' });

			expect(res.status).to.equal(416);
			expect(res.headers['content-range']).to.equal('bytes */11');
			expect(res.headers['access-control-allow-origin']).to.equal('*');
		});

		it('answers 404 and logs when a listed file is deleted after startup', async () => {
			const logged = mock.method(SystemLogger, 'error', () => undefined);
			fs.rmSync(path.join(clientDir, 'deleted.txt'));
			const res = await request('/chat/deleted.txt');
			logged.mock.restore();
			expect(res.status).to.equal(404);
			expect(logged.mock.callCount()).to.equal(1);
			expect(res.headers['access-control-allow-origin']).to.equal('*');
		});

		it('decodes the request path once', async () => {
			expect((await request('/chat/a%2520b.txt')).body).to.equal('percent');
			expect((await request('/chat/a%20b.txt')).body).to.equal('space');
		});

		it('passes an absolute-form request target on to the next route', async () => {
			const { port } = server.address() as AddressInfo;
			const res = await request(`http://127.0.0.1:${port}/chat/file.txt`);
			expect(res.status).to.equal(200);
			expect(res.body).to.equal('fallback');
		});

		it('serves the other files when one entry is a broken symlink', async () => {
			expect((await request('/chat/broken.txt')).body).to.equal('fallback');
			expect((await request('/chat/sub/nested.txt')).body).to.equal('nested');
		});

		it('returns undefined for a missing file, a directory, the wrong case, ../ and %2e%2e traversal, an encoded slash or backslash, a null byte, an absolute path, a symlinked directory, a dotfile', async () => {
			for (const target of [
				'/chat/missing.txt',
				'/chat/sub',
				'/chat/FILE.txt',
				'/chat/../secret.txt',
				'/chat/sub/%2e%2e/%2e%2e/secret.txt',
				'/chat/%2e%2e/secret.txt',
				'/chat/%252e%252e/secret.txt',
				'/chat/sub%5c..%5c..%5csecret.txt',
				`/chat${path.join(root, 'secret.txt')}`,
				'/chat/file.txt%00.png',
				'/chat/outside/secret.txt',
				'/chat/outside/client/file.txt',
				'/chat/sub%2Fnested.txt',
				'/file.txt',
				'/chat/.DS_Store',
				'/chat/.hidden/file.txt',
				'/chat/BUNDLE/chunk-abc.js',
			]) {
				const res = await request(target);
				expect(res.body, target).to.equal('fallback');
			}
			expect((await request('/chat/sub\\..\\..\\secret.txt')).status).to.equal(400);
		});

		it('bundle chunk gets Cache-Control public, max-age=31536000, immutable', async () => {
			for (const target of ['/chat/bundle/chunk-abc.js', '/chat/%62undle/chunk-abc.js']) {
				const res = await request(target);

				expect(res.status, target).to.equal(200);
				expect(res.headers, target).to.include({
					'content-type': 'text/javascript; charset=utf-8',
					'cache-control': 'public, max-age=31536000, immutable',
				});
			}
		});

		it('missing file under bundle/ answers 404 with Cache-Control no-cache', async () => {
			const res = await request('/chat/bundle/chunk-missing.js');

			expect(res.status).to.equal(404);
			expect(res.headers['cache-control']).to.equal('no-cache');
		});

		it('sets Access-Control-Allow-Origin and the cache_version cookie', async () => {
			cors.setCachingVersion('v1');
			const res = await request('/chat/file.txt');
			cors.setCachingVersion('');

			expect(res.headers['access-control-allow-origin']).to.equal('*');
			expect(res.headers['set-cookie']).to.deep.equal(['cache_version=v1; Path=/']);
		});
	});
});
