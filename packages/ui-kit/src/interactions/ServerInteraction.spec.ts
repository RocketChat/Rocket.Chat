import { isComposerInsertServerInteraction, isComposerQuoteServerInteraction, isServerInteraction } from './ServerInteraction.js';

const base = { triggerId: 't', appId: 'app', rid: 'room' };

describe('composer.insert', () => {
	it.each([
		[{ ...base, type: 'composer.insert', text: 'hi' }],
		[{ ...base, type: 'composer.insert', text: 'hi', mode: 'append', tmid: 'thread' }],
		[{ ...base, type: 'composer.insert', text: 'hi', mode: 'replace' }],
	])('accepts %j', (input) => {
		expect(isComposerInsertServerInteraction(input)).toBe(true);
		expect(isServerInteraction(input)).toBe(true);
	});

	it.each([
		['missing rid', { type: 'composer.insert', triggerId: 't', appId: 'app', text: 'hi' }],
		['wrong mode', { ...base, type: 'composer.insert', text: 'hi', mode: 'prepend' }],
		['missing text', { ...base, type: 'composer.insert' }],
	])('rejects %s', (_name, input) => {
		expect(isComposerInsertServerInteraction(input)).toBe(false);
		expect(isServerInteraction(input)).toBe(false);
	});
});

describe('composer.quote', () => {
	it('accepts a valid interaction', () => {
		const input = { ...base, type: 'composer.quote', mid: 'message', tmid: 'thread' };
		expect(isComposerQuoteServerInteraction(input)).toBe(true);
		expect(isServerInteraction(input)).toBe(true);
	});

	it.each([
		['missing rid', { type: 'composer.quote', triggerId: 't', appId: 'app', mid: 'message' }],
		['missing mid', { ...base, type: 'composer.quote' }],
	])('rejects %s', (_name, input) => {
		expect(isComposerQuoteServerInteraction(input)).toBe(false);
		expect(isServerInteraction(input)).toBe(false);
	});
});
