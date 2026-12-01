import { parse, toPlainText } from '../src/index.js';

const roundtrip = (input: string, expected: string) => expect(toPlainText(parse(input))).toBe(expected);

describe('toPlainText', () => {
	it('plain text unchanged', () => {
		roundtrip('Hello world', 'Hello world');
	});

	it('strips bold', () => {
		roundtrip('*Hello* world', 'Hello world');
	});

	it('strips italic', () => {
		roundtrip('_Hello_ world', 'Hello world');
	});

	it('strips strikethrough', () => {
		roundtrip('~Hello~ world', 'Hello world');
	});

	it('strips nested formatting', () => {
		roundtrip('*_Hello_* world', 'Hello world');
	});

	it('unwraps inline code', () => {
		roundtrip('say `hello`', 'say hello');
	});

	it('unwraps code block', () => {
		roundtrip('```\nline one\nline two\n```', 'line one\nline two');
	});

	it('extracts link label', () => {
		roundtrip('[click here](https://example.com)', 'click here');
	});

	it('uses URL when link has no label', () => {
		roundtrip('https://example.com', 'https://example.com');
	});

	it('strips heading markers', () => {
		roundtrip('# Title', 'Title');
	});

	it('unwraps blockquote', () => {
		roundtrip('> quoted text', 'quoted text');
	});

	it('preserves emoji unicode', () => {
		roundtrip('hello 😀', 'hello 😀');
	});

	it('preserves emoji shortcode', () => {
		roundtrip('hello :smile:', 'hello :smile:');
	});

	it('handles big emoji', () => {
		roundtrip('😀😀😀', '😀😀😀');
	});

	it('preserves @mention', () => {
		roundtrip('cc @admin', 'cc admin');
	});

	it('preserves #channel', () => {
		roundtrip('see #general', 'see general');
	});

	it('handles unordered list', () => {
		roundtrip('- item one\n- item two', 'item one\nitem two');
	});

	it('handles ordered list', () => {
		roundtrip('1. first\n2. second', 'first\nsecond');
	});

	it('handles table', () => {
		const input = '| A | B |\n| --- | --- |\n| 1 | 2 |';
		expect(toPlainText(parse(input))).toContain('A');
		expect(toPlainText(parse(input))).toContain('1');
	});

	it('handles line breaks', () => {
		roundtrip('line one\nline two', 'line one\nline two');
	});

	it('handles multiline message with mixed formatting', () => {
		const input = '*Hello* _world_\n> quote\n- item';
		const result = toPlainText(parse(input));
		expect(result).toContain('Hello');
		expect(result).toContain('world');
		expect(result).toContain('quote');
		expect(result).toContain('item');
	});

	it('returns empty string for whitespace-only input', () => {
		roundtrip(' ', '');
	});
});
