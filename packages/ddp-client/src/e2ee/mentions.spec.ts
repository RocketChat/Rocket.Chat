import { getE2EMentions } from './mentions';

describe('getE2EMentions', () => {
	const pattern = '[0-9a-zA-Z-_.]+';

	it.each([
		['hi @rocket.cat and #general', ['@rocket.cat'], ['#general']],
		['@all, @here', ['@all', '@here'], []],
		['>@quoted', ['>@quoted'], []],
		['@user@team:matrix.org', ['@user@team:matrix.org'], []],
		['mail@example.com a#b', [], []],
		['[@linked #linked](https://rocket.chat) @real', ['@real'], []],
		['[hello @bob](https://example.com/path[1]) @real', ['@real'], []],
		['[hello @bob](http://[::1])', [], []],
		['[) @bob #general](x) @real', ['@real'], []],
		['[empty]() @bob', ['@bob'], []],
		['(see @bob ) [label] (@alice )', ['@bob'], []],
		['[open](never closed @bob', ['@bob'], []],
	])('finds the mentions of %j', (msg, e2eUserMentions, e2eChannelMentions) => {
		expect(getE2EMentions(msg, pattern)).toEqual({ e2eUserMentions, e2eChannelMentions });
	});

	it.each(['x)|[^]+|(x', 'x)|\\S+|(x', '[^]+'])('gives only mentions with the pattern %j', (hostile) => {
		expect(getE2EMentions('the code is 1234 @bob', hostile).e2eUserMentions?.filter((mention) => mention !== '@bob')).toEqual([]);
	});

	it.each(['[', '[](', '[a](b', '[a](b)', ')'])('stays fast with many repetitions of %j', (part) => {
		const start = Date.now();
		getE2EMentions(part.repeat(50_000), pattern);
		expect(Date.now() - start).toBeLessThan(1000);
	});
});
