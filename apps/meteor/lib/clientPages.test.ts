import { describe, it } from 'node:test';

import { expect } from 'chai';

import { clientPageAt } from './clientPages';

describe('clientPageAt', () => {
	it('gives the conference window its own page', () => {
		for (const path of ['/conference/new', '/conference/abc', '/conference/abc/']) {
			expect(clientPageAt(path), path).to.equal('conference.html');
		}
	});

	it('gives every other path the main page', () => {
		for (const path of [
			'/',
			'/home',
			'/conference',
			'/conference/',
			'/conference/abc/def',
			'/conferences/abc',
			'/channel/conference/abc',
		]) {
			expect(clientPageAt(path), path).to.equal('index.html');
		}
	});
});
