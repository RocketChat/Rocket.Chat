import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, afterEach, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';

describe('getClientVersion', () => {
	let getClientVersion: typeof import('./clientVersion').getClientVersion;
	let dir: string;
	let manifest: string;
	const inheritedEnv = 'AUTOUPDATE_VERSION' in process.env ? { AUTOUPDATE_VERSION: process.env.AUTOUPDATE_VERSION } : {};

	before(async () => {
		delete process.env.AUTOUPDATE_VERSION;
		dir = mkdtempSync(path.join(tmpdir(), 'client-version-'));
		manifest = path.join(dir, 'vite-manifest.json');
		mock.module('../privateAssets', { exports: { resolvePrivateAsset: () => manifest } });
		mock.module('../../../rocketchat.info', { exports: { Info: { version: '9.2.0', commit: { hash: 'abc' } } } });
		({ getClientVersion } = await import('./clientVersion'));
	});

	after(() => {
		mock.restoreAll();
		rmSync(dir, { recursive: true, force: true });
		Object.assign(process.env, inheritedEnv);
	});

	afterEach(() => {
		delete process.env.AUTOUPDATE_VERSION;
		rmSync(manifest, { force: true });
	});

	it('names the web.browser build with one version for every field', () => {
		writeFileSync(manifest, '{"index.html":{}}');

		const { _id, version, versionRefreshable, versionNonRefreshable } = getClientVersion();

		expect(_id).to.equal('web.browser');
		expect(version).to.match(/^[0-9a-f]{40}$/);
		expect(versionRefreshable).to.equal(version);
		expect(versionNonRefreshable).to.equal(version);
	});

	it('changes with the client build', () => {
		writeFileSync(manifest, '{"index.html":{"file":"a.js"}}');
		const before = getClientVersion().version;

		writeFileSync(manifest, '{"index.html":{"file":"b.js"}}');

		expect(getClientVersion().version).to.not.equal(before);
	});

	it('stays the same without a client build', () => {
		expect(getClientVersion().version).to.equal(getClientVersion().version);
	});

	it('is AUTOUPDATE_VERSION when it is set', () => {
		writeFileSync(manifest, '{"index.html":{}}');
		process.env.AUTOUPDATE_VERSION = 'release-1';

		expect(getClientVersion()).to.include({ version: 'release-1', versionRefreshable: 'release-1', versionNonRefreshable: 'release-1' });
	});
});
