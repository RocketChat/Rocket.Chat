import { parse } from '../src/index.js';
import { bold, inlineKatex, italic, katex, link, paragraph, plain, strike } from './helpers.js';

test.each([
	[String.raw`\\(a\\)`, [paragraph([plain(String.raw`\(a\)`)])]],
	[String.raw`\\(a\)`, [paragraph([plain(String.raw`\(a\)`)])]],
	[String.raw`show \\(x\\) then \(y\)`, [paragraph([plain(String.raw`show \(x\) then `), inlineKatex('y')])]],
	[String.raw`\\server\share`, [paragraph([plain(String.raw`\\server\share`)])]],
	[
		`\\[
      \\f\\relax{x} = \\int_{-\\infty}^\\infty
      \\f\\hat\\xi\\,e^{2 \\pi i \\xi x}
      \\,d\\xi
    \\]`,
		[
			katex(`
      \\f\\relax{x} = \\int_{-\\infty}^\\infty
      \\f\\hat\\xi\\,e^{2 \\pi i \\xi x}
      \\,d\\xi
    `),
		],
	],
	['Easy as \\(E = mc^2\\), right?', [paragraph([plain('Easy as '), inlineKatex('E = mc^2'), plain(', right?')])]],
])('parses %p', (input, output) => {
	expect(parse(input, { katex: { parenthesisSyntax: true } })).toEqual(output);
});

test.each([
	[String.raw`\\(a\\)`, String.raw`\(a\)`],
	[String.raw`see\\(a\\)text`, String.raw`see\(a\)text`],
	[String.raw`\* and \\server\share`, String.raw`\* and \\server\share`],
])('handles escaped delimiters in Markdown link labels: %p', (label, expected) => {
	const href = 'https://example.com/path_(one)';
	const input = `[${label}](${href})`;
	expect(parse(input, { katex: { parenthesisSyntax: true } })).toEqual([paragraph([link(href, [plain(expected)])])]);
	expect(parse(input)).toEqual([paragraph([link(href, [plain(label)])])]);
});

test.each([
	['*', bold],
	['**', bold],
	['_', italic],
	['~', strike],
	['~~', strike],
] as const)('handles escaped delimiters inside %s emphasis', (marker, emphasis) => {
	const content = String.raw`x\\(a\\) and y\z`;
	const input = marker + content + marker;
	expect(parse(input, { katex: { parenthesisSyntax: true } })).toEqual([paragraph([emphasis([plain(String.raw`x\(a\) and y\z`)])])]);
	expect(parse(input)).toEqual([paragraph([emphasis([plain(content)])])]);
});

test.each([
	['*', bold],
	['**', bold],
	['_', italic],
] as const)('keeps backticks after an ordinary backslash plain inside %s emphasis', (marker, emphasis) => {
	const content = 'x\\`a`';
	const input = marker + content + marker;
	const expected = [paragraph([emphasis([plain(content)])])];
	expect(parse(input)).toEqual(expected);
	expect(parse(input, { katex: { parenthesisSyntax: true } })).toEqual(expected);
});

test('preserves doubled backslashes when only dollar syntax is enabled', () => {
	const input = String.raw`\\(a\\)`;
	expect(parse(input, { katex: { dollarSyntax: true } })).toEqual([paragraph([plain(input)])]);
});

test.each([
	['$$E = mc^2$$', [katex('E = mc^2')]],
	['$E = mc^2$', [paragraph([inlineKatex('E = mc^2')])]],
	['Easy as $E = mc^2$, right?', [paragraph([plain('Easy as '), inlineKatex('E = mc^2'), plain(', right?')])]],
	['$$\n\\sum_{i=1}^{n} x_i\n$$', [katex('\n\\sum_{i=1}^{n} x_i\n')]],
	['$$\\frac{a}{b} + \\sqrt{c}$$', [katex('\\frac{a}{b} + \\sqrt{c}')]],
	['$a$ text $b$', [paragraph([inlineKatex('a'), plain(' text '), inlineKatex('b')])]],
	['$x$ and $y$', [paragraph([inlineKatex('x'), plain(' and '), inlineKatex('y')])]],
])('parses %p', (input, output) => {
	expect(parse(input, { katex: { dollarSyntax: true } })).toMatchObject(output);
});

test.each([
	[String.raw`\\(a\\)`, [paragraph([plain(String.raw`\\(a\\)`)])]],
	['$$E = mc^2$$', [paragraph([plain('$$E = mc^2$$')])]],
	['$E = mc^2$', [paragraph([plain('$E = mc^2$')])]],
	['\\(E = mc^2\\)', [paragraph([plain('\\(E = mc^2\\)')])]],
])('parses KaTeX as plain text when syntax options are disabled: %p', (input, output) => {
	expect(parse(input)).toMatchObject(output);
});
