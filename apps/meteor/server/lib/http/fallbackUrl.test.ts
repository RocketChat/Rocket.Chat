import { describe, it } from 'node:test';

import { expect } from 'chai';

import { fallbackUrlUnder, pathnameOf, routePatternUnder, searchParamsOf } from './fallbackUrl';

describe('searchParamsOf', () => {
	for (const [url, params] of [
		['/f?a=1&b=x+y%20z&c', { a: '1', b: 'x y z', c: '' }],
		['/f?a=1?b', { a: '1?b' }],
		['//?a=1', { a: '1' }],
		['/f?a=1#top', { a: '1' }],
		['/f#top&a=1', {}],
		['/f#top?a=1', {}],
		['/f?a=%zz', { a: '%zz' }],
		['/f', {}],
		['//', {}],
		['', {}],
	] as const) {
		it(`should read the query parameters of "${url}"`, () => {
			expect(Object.fromEntries(searchParamsOf(url))).to.deep.equal(params);
		});
	}
});

describe('fallbackUrlUnder', () => {
	describe('without a path prefix', () => {
		it('should give the url relative to the mount path, query included', () => {
			expect(fallbackUrlUnder('/i18n/en.json?v=1', '/i18n', '')).to.equal('/en.json?v=1');
			expect(fallbackUrlUnder('/i18n', '/i18n', '')).to.equal('/');
			expect(fallbackUrlUnder('/i18n?v=1', '/i18n', '')).to.equal('/?v=1');
			expect(fallbackUrlUnder('/i18n//x', '/i18n', '')).to.equal('//x');
			expect(fallbackUrlUnder('/scripts_a/b.js', '', '')).to.equal('/scripts_a/b.js');
		});

		it('should keep the encoding of what follows the mount path', () => {
			expect(fallbackUrlUnder('/i18n/en%2Ejson', '/i18n', '')).to.equal('/en%2Ejson');
		});

		it('should end the path at a fragment, as at a query string', () => {
			expect(fallbackUrlUnder('/robots.txt#x', '/robots.txt', '')).to.equal('/#x');
			expect(fallbackUrlUnder('/i18n#x', '/i18n', '')).to.equal('/#x');
			expect(fallbackUrlUnder('/scripts#x', '', '')).to.equal('/scripts#x');
			expect(fallbackUrlUnder('/i18n#/x', '/i18n', '')).to.equal('/#/x');
			expect(fallbackUrlUnder('/i18nx#/', '/i18n', '')).to.equal(undefined);
		});

		it('should leave out a path that reaches the mount path only once decoded, normalized, or in another case', () => {
			for (const target of ['/%6918n/en.json', '/x/../i18n/en.json', '//i18n/en.json', '/I18N/en.json', '/i18nx', '/i18n.json']) {
				expect(fallbackUrlUnder(target, '/i18n', ''), target).to.equal(undefined);
			}
		});

		it('should leave out a request target that is not a path', () => {
			expect(fallbackUrlUnder('http://localhost/i18n/en.json', '/i18n', '')).to.equal(undefined);
			expect(fallbackUrlUnder('*', '', '')).to.equal(undefined);
			expect(fallbackUrlUnder(undefined, '', '')).to.equal(undefined);
		});
	});

	describe('under a path prefix', () => {
		it('should give the url without the prefix and relative to the mount path', () => {
			expect(fallbackUrlUnder('/step6/i18n/en.json?v=1', '/i18n', '/step6')).to.equal('/en.json?v=1');
			expect(fallbackUrlUnder('/step6/scripts_x.js', '', '/step6')).to.equal('/scripts_x.js');
		});

		it('should find the prefix in the normalized path, as Meteor does', () => {
			expect(fallbackUrlUnder('/step6/x/../i18n/en.json', '/i18n', '/step6')).to.equal('/en.json');
			expect(fallbackUrlUnder('/x/../step6/i18n/en.json', '/i18n', '/step6')).to.equal('/en.json');
		});

		it('should leave out a request outside the prefix, or with the prefix encoded or in another case', () => {
			for (const target of [
				'/i18n/en.json',
				'/st%65p6/i18n/en.json',
				'/Step6/i18n/en.json',
				'//step6/i18n/en.json',
				'/step6//i18n/en.json',
			]) {
				expect(fallbackUrlUnder(target, '/i18n', '/step6'), target).to.equal(undefined);
			}
		});

		it('should serve robots.txt at the root of the host too, but nothing under it there', () => {
			expect(fallbackUrlUnder('/robots.txt', '/robots.txt', '/step6')).to.equal('/');
			expect(fallbackUrlUnder('/robots.txt?x=1', '/robots.txt', '/step6')).to.equal('/?x=1');
			expect(fallbackUrlUnder('/step6/robots.txt/x', '/robots.txt', '/step6')).to.equal('/x');
			expect(fallbackUrlUnder('/robots.txt/x', '/robots.txt', '/step6')).to.equal(undefined);
		});

		it('should end the path at a fragment, and serve robots.txt with one at the root of the host', () => {
			expect(fallbackUrlUnder('/step6/i18n/en.json#x', '/i18n', '/step6')).to.equal('/en.json');
			expect(fallbackUrlUnder('/robots.txt#x', '/robots.txt', '/step6')).to.equal('/#x');
		});

		it('should match a percent-encoded prefix as it is received', () => {
			expect(fallbackUrlUnder('/ch%C3%A4t/i18n/en.json', '/i18n', '/ch%C3%A4t')).to.equal('/en.json');
			expect(fallbackUrlUnder('/chät/i18n/en.json', '/i18n', '/ch%C3%A4t')).to.equal('/en.json');
			expect(fallbackUrlUnder('/ch%c3%a4t/i18n/en.json', '/i18n', '/ch%C3%A4t')).to.equal(undefined);
		});

		it('should leave out a request target Meteor cannot parse', () => {
			expect(fallbackUrlUnder('//a b/i18n/en.json', '/i18n', '/step6')).to.equal(undefined);
		});
	});

	describe('routePatternUnder', () => {
		it('should give the pattern of every path under the mount path inside the prefix', () => {
			expect(routePatternUnder('/i18n', '')).to.equal('/i18n/*');
			expect(routePatternUnder('', '')).to.equal('/*');
			expect(routePatternUnder('/i18n', '/step6')).to.equal('/step6/i18n/*');
		});

		it('should decode a percent-encoded prefix, as Hono matches the decoded path', () => {
			expect(routePatternUnder('/i18n', '/ch%C3%A4t')).to.equal('/chät/i18n/*');
			expect(routePatternUnder('', '/my%20chat')).to.equal('/my chat/*');
			expect(routePatternUnder('/i18n', '/bad%E0')).to.equal('/bad%E0/i18n/*');
		});
	});

	describe('pathnameOf', () => {
		it('should end the path at the first query string or fragment', () => {
			expect(pathnameOf('/a/b?c#d')).to.equal('/a/b');
			expect(pathnameOf('/a/b#c?d')).to.equal('/a/b');
			expect(pathnameOf('/a/b')).to.equal('/a/b');
		});
	});
});
