import { describe, it } from 'node:test';

import { expect } from 'chai';

import type { ViteManifest } from './clientEntryTags';
import { getClientEntryTags } from './clientEntryTags';

const manifest: ViteManifest = {
	'conference.html': { file: 'bundle/conference-pqr.js', isEntry: true, imports: ['_react.js'] },
	'index.html': {
		file: 'bundle/index-abc.js',
		isEntry: true,
		css: ['bundle/index-abc.css'],
		imports: ['_react.js', '_lib.js'],
	},
	'_react.js': { file: 'bundle/react-def.js' },
	'_lib.js': { file: 'bundle/lib-ghi.js', css: ['bundle/lib-ghi.css'], imports: ['_react.js', '_util.js'] },
	'_util.js': { file: 'bundle/util-jkl.js' },
	'client/views/admin/index.ts': { file: 'bundle/admin-mno.js', css: ['bundle/admin-mno.css'] },
};

describe('getClientEntryTags', () => {
	it('loads the stylesheets of the entry and every chunk it imports, then preloads those chunks and runs the entry', () => {
		expect(getClientEntryTags(manifest, 'index.html', '').split('\n')).to.deep.equal([
			'<link rel="stylesheet" crossorigin href="/bundle/lib-ghi.css">',
			'<link rel="stylesheet" crossorigin href="/bundle/index-abc.css">',
			'<link rel="modulepreload" crossorigin href="/bundle/react-def.js">',
			'<link rel="modulepreload" crossorigin href="/bundle/util-jkl.js">',
			'<link rel="modulepreload" crossorigin href="/bundle/lib-ghi.js">',
			'<script type="module" crossorigin src="/bundle/index-abc.js"></script>',
		]);
	});

	it('loads only what the entry of the given page needs', () => {
		expect(getClientEntryTags(manifest, 'conference.html', '').split('\n')).to.deep.equal([
			'<link rel="modulepreload" crossorigin href="/bundle/react-def.js">',
			'<script type="module" crossorigin src="/bundle/conference-pqr.js"></script>',
		]);
	});

	it('leaves the chunks only loaded on demand out', () => {
		expect(getClientEntryTags(manifest, 'index.html', '')).to.not.include('admin-mno');
	});

	for (const [name, prefix, bundleUrl] of [
		['a path prefix', '/chat', '/chat/bundle/'],
		['a CDN', 'https://cdn.example.com/', 'https://cdn.example.com/bundle/'],
	] as const) {
		it(`serves every file under ${name}`, () => {
			const tags = getClientEntryTags(manifest, 'index.html', prefix).split('\n');
			expect(tags).to.have.lengthOf(6);
			tags.forEach((tag) => expect(tag).to.include(`"${bundleUrl}`));
		});
	}

	it('escapes the prefix', () => {
		expect(getClientEntryTags(manifest, 'index.html', 'https://cdn.example.com/"><x')).to.include(
			'src="https://cdn.example.com/&quot;&gt;&lt;x/bundle/index-abc.js"',
		);
	});

	it('renders nothing for a manifest without an entry', () => {
		expect(getClientEntryTags({ '_react.js': { file: 'bundle/react-def.js' } }, 'index.html', '')).to.equal('');
	});
});
