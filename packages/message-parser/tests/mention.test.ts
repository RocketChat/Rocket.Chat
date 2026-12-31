import { parse } from '../src/index.js';
import { paragraph, plain, mentionUser, mentionChannel, bold, emojiUnicode, italic } from './helpers.js';

test.each([
	['@guilherme.gazzo', [paragraph([mentionUser('guilherme.gazzo')])]],
	['@guilherme.gazzo. ', [paragraph([mentionUser('guilherme.gazzo.'), plain(' ')])]],
	['#GENERAL', [paragraph([mentionChannel('GENERAL')])]],
	['<#general>', [paragraph([plain('<#general>')])]],
	['!#general', [paragraph([plain('!#general')])]],
	['-#dev.team', [paragraph([plain('-#dev.team')])]],
	['!#dev.team', [paragraph([plain('!#dev.team')])]],
	['x#dev.team', [paragraph([plain('x#dev.team')])]],
	['-#dev.team foo', [paragraph([plain('-#dev.team foo')])]],
	['-#dev.team #general', [paragraph([plain('-#dev.team '), mentionChannel('general')])]],
	['x#_italic_', [paragraph([plain('x#'), italic([plain('italic')])])]],
	['_x#dev_', [paragraph([italic([plain('x#dev')])])]],
	['x#a-#general', [paragraph([plain('x#a-#general')])]],
	['☀#general', [paragraph([emojiUnicode('☀'), mentionChannel('general')])]],
	['@user:server.com', [paragraph([mentionUser('user:server.com')])]],
	['@marcos.defendi:matrix.org', [paragraph([mentionUser('marcos.defendi:matrix.org')])]],
	['@username@example.com', [paragraph([mentionUser('username@example.com')])]],
	['@099fnd2ee@example.com', [paragraph([mentionUser('099fnd2ee@example.com')])]],
	['@téstãçâò', [paragraph([mentionUser('téstãçâò')])]],
	['@สมชาย', [paragraph([mentionUser('สมชาย')])]],
	['@李祖阳', [paragraph([mentionUser('李祖阳')])]],
	['@あおい', [paragraph([mentionUser('あおい')])]],
	['@アオイ', [paragraph([mentionUser('アオイ')])]],
	['@Владимир', [paragraph([mentionUser('Владимир')])]],
	['@Кириллица', [paragraph([mentionUser('Кириллица')])]],
	['test @Кириллица test', [paragraph([plain('test '), mentionUser('Кириллица'), plain(' test')])]],
	['@here\u00a0@john.doe', [paragraph([mentionUser('here'), plain('\u00a0'), mentionUser('john.doe')])]],
	['**hi\u00a0@john.doe**', [paragraph([bold([plain('hi\u00a0'), mentionUser('john.doe')])])]],
])('parses %p', (input, output) => {
	expect(parse(input)).toEqual(output);
});
