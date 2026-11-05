import { isExternal } from './getBaseURI.js';

describe('isExternal', () => {
	const base = document.baseURI;

	it.each(['https://example.com/', 'mailto:a@b.c'])('treats %s as external', (href) => {
		expect(isExternal(href)).toBe(true);
	});

	it.each(['home', 'channel/general', 'apis', 'api-keys'])('treats the client page %s as internal', (path) => {
		expect(isExternal(`${base}${path}`)).toBe(false);
	});

	it.each(['api', 'api/info', 'api/docs/json?withUndocumented=true', 'api-docs', 'api-docs/', 'api-docs#/Users'])(
		'treats the server page %s as external',
		(path) => {
			expect(isExternal(`${base}${path}`)).toBe(true);
		},
	);
});
