import assert from 'node:assert/strict';
import { it, mock } from 'node:test';

import RFC2813 from '.';
import type { PeerCommand } from './peerCommandHandlers';
import { createFakeUser } from '../../../../../tests/mocks/data';

const config = { server: { name: 'chat.test', host: 'localhost', port: 6667, description: 'Chat' }, passwords: { local: 'test' } };

it('routes channel and direct IRC messages to the appropriate recipient', () => {
	const server = new RFC2813(config);
	const events: PeerCommand[] = [];
	server.on('peerCommand', (event) => events.push(event));
	server.onReceiveFromPeer(':alice PRIVMSG #general :hello room\r\n:alice PRIVMSG bob :hello bob\r\n');
	assert.deepEqual(events, [
		{ identifier: 'sentMessage', args: { nick: 'alice', roomName: 'general', message: 'hello room' } },
		{ identifier: 'sentMessage', args: { nick: 'alice', recipientNick: 'bob', message: 'hello bob' } },
	]);
});

it('writes a separate PRIVMSG for each line of a local message', () => {
	const server = new RFC2813(config);
	const write = mock.method(server, 'write', () => true);
	const user = { ...createFakeUser(), profile: { irc: { nick: 'bob' } } };
	server.onReceiveFromLocal('sentMessage', { to: '#general', user, message: 'hello\r\nthere' });
	assert.deepEqual(
		write.mock.calls.map((call) => call.arguments[0]),
		[
			{ command: 'PRIVMSG', prefix: 'bob', parameters: ['#general'], trailer: 'hello' },
			{ command: 'PRIVMSG', prefix: 'bob', parameters: ['#general'], trailer: 'there' },
		],
	);
});
