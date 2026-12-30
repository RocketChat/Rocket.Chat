import { describe, it } from 'node:test';

import { expect } from 'chai';

import { clientPageAt } from './clientPages';

describe('clientPageAt', () => {
	it('gives the conference window its own page', () => {
		expect(clientPageAt('/conference-window')).to.equal('conference.html');
		expect(clientPageAt('/conference-window/abc')).to.equal('conference.html');
	});

	it('gives every other path the main page', () => {
		for (const path of ['/', '/home', '/conference/abc', '/conference-windows', '/channel/conference-window']) {
			expect(clientPageAt(path), path).to.equal('index.html');
		}
	});
});
