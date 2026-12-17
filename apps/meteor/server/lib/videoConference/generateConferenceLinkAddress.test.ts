import { describe, it } from 'node:test';

import { expect } from 'chai';

import { wordlist } from '../../../lib/wordList';
import { generateConferenceLinkAddress } from './generateConferenceLinkAddress';

describe('generateConferenceLinkAddress', () => {
	it('is three words of the list joined by hyphens', () => {
		const words = generateConferenceLinkAddress().split('-');

		expect(words).to.have.lengthOf(3);
		for (const word of words) {
			expect(wordlist).to.include(word);
		}
	});

	it('picks new words each time', () => {
		const addresses = new Set(Array.from({ length: 20 }, () => generateConferenceLinkAddress()));

		expect(addresses.size).to.be.greaterThan(1);
	});
});
