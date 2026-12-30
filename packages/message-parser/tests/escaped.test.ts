import { parse } from '../src/index.js';
import { paragraph, plain, bold, italic, strike } from './helpers.js';

test.each([
	['¯\\\\_(ツ)_/¯', [paragraph([plain('¯\\_(ツ)_/¯')])]],
	['\\*escaped as*bold*escaped*', [paragraph([plain('*escaped as'), bold([plain('bold')]), plain('escaped*')])]],
	['\\*not bold*', [paragraph([plain('*not bold*')])]],
	['*_~`#.'.split('').join('\\'), [paragraph([plain('*_~`#.')])]],
	['\\*not emphasized*', [paragraph([plain('*not emphasized*')])]],
	['\\<br/> tag plain text', [paragraph([plain('\\<br/> tag plain text')])]],
	['\\[it is not a link](/foo)', [paragraph([plain('\\[it is not a link](/foo)')])]],
	['\\`not code`', [paragraph([plain('`not code`')])]],
	['1\\. not a list', [paragraph([plain('1. not a list')])]],
	['\\* not a list', [paragraph([plain('* not a list')])]],
	['\\# not a heading', [paragraph([plain('# not a heading')])]],
	['\\[foo]: /url "not a reference"', [paragraph([plain('\\[foo]: /url "not a reference"')])]],
	['\\&ouml; not a character entity', [paragraph([plain('\\&ouml; not a character entity')])]],
	['\\<t:1708551317:R>', [paragraph([plain('<t:1708551317:R>')])]],
	['*\\<t:1708551317>*', [paragraph([bold([plain('<t:1708551317>')])])]],
	['**\\<t:1708551317:R>**', [paragraph([bold([plain('<t:1708551317:R>')])])]],
	['*at \\<t:1708551317> sharp*', [paragraph([bold([plain('at <t:1708551317> sharp')])])]],
	['_\\<t:1708551317>_', [paragraph([italic([plain('<t:1708551317>')])])]],
	['__\\<t:1708551317:R>__', [paragraph([italic([plain('<t:1708551317:R>')])])]],
	['_*\\<t:1708551317>*_', [paragraph([italic([bold([plain('<t:1708551317>')])])])]],
	['~\\<t:1708551317>~', [paragraph([strike([plain('<t:1708551317>')])])]],
])('parses %p', (input, output) => {
	expect(parse(input)).toEqual(output);
});
