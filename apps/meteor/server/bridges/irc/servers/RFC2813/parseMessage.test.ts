import assert from 'node:assert/strict';
import { it } from 'node:test';

import parseMessage from './parseMessage';

it('parses a sender prefix and keeps the trailing message together', () => {
	assert.deepEqual(parseMessage(':nick!user@host PRIVMSG #general :hello there'), {
		prefix: 'nick!user@host',
		nick: 'nick',
		user: 'user',
		host: 'host',
		command: 'PRIVMSG',
		rawCommand: 'PRIVMSG',
		commandType: 'normal',
		args: ['#general', 'hello there'],
	});
});
it('resolves a numeric server reply without losing the wire command', () => {
	assert.deepEqual(parseMessage(':irc.example 001 nick :Welcome'), {
		prefix: 'irc.example',
		server: 'irc.example',
		command: 'rpl_welcome',
		rawCommand: '001',
		commandType: 'reply',
		args: ['nick', 'Welcome'],
	});
});
