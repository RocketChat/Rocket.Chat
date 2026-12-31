import { describe, it } from 'node:test';

import { expect } from 'chai';

import { safeHtmlDots } from './safeHtmlDots';

describe('safeHtmlDots', () => {
	it('should replace every dot with a complete one-dot-leader character reference', () => {
		expect(safeHtmlDots('J.R. Smith')).to.equal('J&#8228;R&#8228; Smith');
	});

	it('should keep a digit after a dot out of the character reference', () => {
		expect(safeHtmlDots('Bot 2.0')).to.equal('Bot 2&#8228;0');
	});

	it('should leave text without dots unchanged', () => {
		expect(safeHtmlDots('John Smith')).to.equal('John Smith');
	});
});
