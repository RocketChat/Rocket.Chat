import { paragraph, plain, codeLine, code, lineBreak } from './helpers.js';
import { parse } from '../src/index.js';

const multiply = <T>(a: number, element: T): Array<T> => Array.from({ length: a }, () => element);

test.each([
	[
		`\`\`\`
code




code
\`\`\``,
		[code([codeLine(plain('code')), ...multiply(4, codeLine(plain(''))), codeLine(plain('code'))])],
	],
	[
		`\`\`\`
code


\`\`\``,
		[code([codeLine(plain('code')), ...multiply(2, codeLine(plain('')))])],
	],
	[
		`\`\`\`
code
\`\`\``,
		[code([codeLine(plain('code'))])],
	],
	[
		`\`\`\`
var a = "teste";
\`\`\``,
		[code([codeLine(plain('var a = "teste";'))])],
	],
	[
		`\`\`\`javascript
code
\`\`\``,
		[code([codeLine(plain('code'))], 'javascript')],
	],
	[
		`\`\`\`bash c
code
\`\`\``,
		[code([codeLine(plain('code'))], 'bash c')],
	],
	[
		`  \`\`\`
code
\`\`\``,
		[paragraph([plain(`  \`\`\``)]), paragraph([plain(`code`)]), paragraph([plain(`\`\`\``)])],
	],
	[
		`\`\`\`
code
code
\`\`\``,
		[code([codeLine(plain(`code`)), codeLine(plain(`code`))])],
	],
	[
		`\`\`\`
# code
**code**
\`\`\``,
		[code([codeLine(plain(`# code`)), codeLine(plain(`**code**`))])],
	],
	// lines ending in inline code (trailing backtick) must not break the fence
	[
		`\`\`\`
- **Node**: \`22.22.3\`
- **Apps-Engine**: \`1.64.0\`
\`\`\``,
		[code([codeLine(plain('- **Node**: `22.22.3`')), codeLine(plain('- **Apps-Engine**: `1.64.0`'))])],
	],
	[
		`\`\`\`
foo\`
\`\`\``,
		[code([codeLine(plain('foo`'))])],
	],
	[
		`\`\`\`
foo\`\`
\`\`\``,
		[code([codeLine(plain('foo``'))])],
	],
	// diffs and content lines containing triple or more backticks must stay inside the fence
	[
		`\`\`\` diff
martin.mein-iserv.de ~ # diff -u test.txt test2.txt 
--- test.txt    2018-04-16 16:16:44.009313579 +0200
+++ test2.txt   2018-04-16 16:16:58.970366447 +0200
@@ -1 +1,7 @@
 This is a test.
+
+\`\`\`
+some markdown code
+\`\`\`
+
+This is another test line.
\`\`\``,
		[
			code(
				[
					codeLine(plain('martin.mein-iserv.de ~ # diff -u test.txt test2.txt ')),
					codeLine(plain('--- test.txt    2018-04-16 16:16:44.009313579 +0200')),
					codeLine(plain('+++ test2.txt   2018-04-16 16:16:58.970366447 +0200')),
					codeLine(plain('@@ -1 +1,7 @@')),
					codeLine(plain(' This is a test.')),
					codeLine(plain('+')),
					codeLine(plain('+```')),
					codeLine(plain('+some markdown code')),
					codeLine(plain('+```')),
					codeLine(plain('+')),
					codeLine(plain('+This is another test line.')),
				],
				' diff',
			),
		],
	],
	[
		`\`\`\`
foo \`\`\` bar
\`\`\``,
		[code([codeLine(plain('foo ``` bar'))])],
	],
	[
		`\`\`\`
\`\`\`js
const a = 1;
\`\`\`\`
\`\`\``,
		[code([codeLine(plain('```js')), codeLine(plain('const a = 1;')), codeLine(plain('````'))])],
	],
	[
		`\`\`\`
code
\`\`\`  
after`,
		[code([codeLine(plain('code'))]), lineBreak(), paragraph([plain('after')])],
	],
	['```\r\ncode\r\n\r\ncode2\r\n```', [code([codeLine(plain('code')), codeLine(plain('')), codeLine(plain('code2'))])]],
	['```\n\ncode\n```', [code([codeLine(plain('')), codeLine(plain('code'))])]],
	['```\r\n\r\ncode\r\n```', [code([codeLine(plain('')), codeLine(plain('code'))])]],
	['```\n\n```', [code([codeLine(plain(''))])]],
	['```\n```', [paragraph([plain('```')]), paragraph([plain('```')])]],
	[
		`\`\`\`diff
+\`\`\`
unclosed`,
		[paragraph([plain('```diff')]), paragraph([plain('+```')]), paragraph([plain('unclosed')])],
	],
])('parses %p', (input, output) => {
	expect(parse(input)).toEqual(output);
});

test('handles repeated unclosed fence openers in linear time', () => {
	const count = 2000;
	const input = '```js\n'.repeat(count);
	const start = performance.now();
	const result = parse(input);
	const elapsedMs = performance.now() - start;

	expect(result).toHaveLength(count);
	expect(result[0]).toEqual(paragraph([plain('```js')]));
	expect(elapsedMs).toBeLessThan(2000);
});
