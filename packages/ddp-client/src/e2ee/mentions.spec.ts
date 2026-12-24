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
	])('finds the mentions of %j', (msg, e2eUserMentions, e2eChannelMentions) => {
		expect(getE2EMentions(msg, pattern)).toEqual({ e2eUserMentions, e2eChannelMentions });
	});

	it.each(['x)|[^]+|(x', 'x)|\\S+|(x', '[^]+'])('gives only mentions with the pattern %j', (hostile) => {
		expect(getE2EMentions('the code is 1234 @bob', hostile).e2eUserMentions?.filter((mention) => mention !== '@bob')).toEqual([]);
	});
});
