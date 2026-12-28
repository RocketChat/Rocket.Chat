import { parse } from '../src/index.js';
import { image, paragraph, plain } from './helpers.js';

test.each([
	[
		'![image](https://rocket.chat/assets/img/header/logo.svg)',
		[paragraph([image('https://rocket.chat/assets/img/header/logo.svg', plain('image'))])],
	],
	['![](https://rocket.chat/assets/img/header/logo.svg)', [paragraph([image('https://rocket.chat/assets/img/header/logo.svg')])]],
])('parses %p', (input, output) => {
	expect(parse(input)).toEqual(output);
});
