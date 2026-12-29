import { normalizeE164 } from './normalizeE164.js';

describe('normalizeE164', () => {
	it('keys a national number off the given region', () => {
		expect(normalizeE164('011 4321-1000', 'AR')).toBe('+541143211000');
	});

	it('leaves a national number without a key when no region is given, rather than guessing a country', () => {
		expect(normalizeE164('011 4321-1000')).toBeUndefined();
	});

	it('leaves a number it cannot resolve without a key', () => {
		expect(normalizeE164('ext. 204', 'AR')).toBeUndefined();
	});
});
