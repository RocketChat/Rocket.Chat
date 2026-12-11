import { parse, toPlainText } from '../src/index.js';

describe('toPlainText', () => {
	it('plain text unchanged', () => {
		expect(toPlainText(parse('Hello world'))).toBe('Hello world');
	});

	it('strips bold', () => {
		expect(toPlainText(parse('*Hello* world'))).toBe('Hello world');
	});

	it('strips italic', () => {
		expect(toPlainText(parse('_Hello_ world'))).toBe('Hello world');
	});

	it('strips strikethrough', () => {
		expect(toPlainText(parse('~Hello~ world'))).toBe('Hello world');
	});

	it('strips nested formatting', () => {
		expect(toPlainText(parse('*_Hello_* world'))).toBe('Hello world');
	});

	it('unwraps inline code', () => {
		expect(toPlainText(parse('say `hello`'))).toBe('say hello');
	});

	it('unwraps code block', () => {
		expect(toPlainText(parse('```\nline one\nline two\n```'))).toBe('line one\nline two');
	});

	it('extracts link label', () => {
		expect(toPlainText(parse('[click here](https://example.com)'))).toBe('click here');
	});

	it('uses URL when link has no label', () => {
		expect(toPlainText(parse('https://example.com'))).toBe('https://example.com');
	});

	it('strips heading markers', () => {
		expect(toPlainText(parse('# Title'))).toBe('Title');
	});

	it('unwraps blockquote', () => {
		expect(toPlainText(parse('> quoted text'))).toBe('quoted text');
	});

	it('preserves emoji unicode', () => {
		expect(toPlainText(parse('hello 😀'))).toBe('hello 😀');
	});

	it('preserves emoji shortcode', () => {
		expect(toPlainText(parse('hello :smile:'))).toBe('hello :smile:');
	});

	it('handles big emoji', () => {
		expect(toPlainText(parse('😀😀😀'))).toBe('😀😀😀');
	});

	it('preserves @mention', () => {
		expect(toPlainText(parse('cc @admin'))).toBe('cc @admin');
	});

	it('preserves #channel', () => {
		expect(toPlainText(parse('see #general'))).toBe('see #general');
	});

	it('handles unordered list', () => {
		expect(toPlainText(parse('- item one\n- item two'))).toBe('item one\nitem two');
	});

	it('handles ordered list', () => {
		expect(toPlainText(parse('1. first\n2. second'))).toBe('first\nsecond');
	});

	it('handles table', () => {
		expect(toPlainText(parse('| A | B |\n| --- | --- |\n| 1 | 2 |'))).toBe('A\tB\n1\t2');
	});

	it('handles line breaks', () => {
		expect(toPlainText(parse('line one\nline two'))).toBe('line one\nline two');
	});

	it('handles multiline message with mixed formatting', () => {
		expect(toPlainText(parse('*Hello* _world_\n> quote\n- item'))).toBe('Hello world\nquote\nitem');
	});

	it('preserves emoticon original text', () => {
		expect(toPlainText(parse(':)', { emoticons: true }))).toBe(':)');
	});

	it('handles double newline spacing', () => {
		expect(toPlainText(parse('a\n\nb'))).toBe('a\n\nb');
	});

	it('handles horizontal rule', () => {
		expect(toPlainText(parse('above\n---\nbelow'))).toBe('above\n\nbelow');
	});

	it('hides spoiler content', () => {
		expect(toPlainText(parse('The answer is ||42||'))).toBe('The answer is ||…||');
	});

	it('hides spoiler block content', () => {
		expect(toPlainText(parse('||\nhidden\n||'))).toBe('||…||');
	});

	it('keeps colors', () => {
		expect(toPlainText(parse('Brand color:#e60000', { colors: true }))).toBe('Brand color:#e60000');
	});

	it('keeps color alpha when not opaque', () => {
		expect(toPlainText(parse('color:#e6000080', { colors: true }))).toBe('color:#e6000080');
	});

	it('returns empty string for whitespace-only input', () => {
		expect(toPlainText(parse(' '))).toBe('');
	});
});
