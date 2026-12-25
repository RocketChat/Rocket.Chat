import assert from 'node:assert/strict';
import net from 'node:net';
import { test } from 'node:test';

import POP3Client from '../src/index.ts';

test('authenticates, lists and retrieves messages over the POP3 wire protocol', (t) => {
	const socket = new net.Socket();
	t.mock.method(net, 'createConnection', () => socket);
	const write = t.mock.method(socket, 'write', () => true);
	const reply = (data: string) => socket.emit('data', Buffer.from(data));

	const client = new POP3Client(110, 'mail.example');
	const messages: string[] = [];
	client.on('connect', () => client.login('user', 'pass'));
	client.on('login', (ok) => {
		assert.ok(ok);
		client.list();
	});
	client.on('list', (ok, count, _number, sizes) => {
		assert.ok(ok);
		assert.equal(count, 1);
		assert.equal(sizes?.[1], '5');
		client.retr(1);
	});
	client.on('retr', (ok, number, body) => {
		assert.ok(ok);
		assert.equal(number, 1);
		assert.ok(body !== null);
		messages.push(body);
	});

	reply('+OK ready\r\n');
	reply('+OK user\r\n');
	reply('+OK logged in\r\n');
	reply('+OK maildrop\r\n1 5\r\n.\r\n');
	reply('+OK message\r\nhel');
	assert.deepEqual(messages, []);
	reply('lo\r\n.\r\n');

	assert.deepEqual(messages, ['hello']);
	assert.deepEqual(write.mock.calls.map(({ arguments: [command] }) => command), ['USER user\r\n', 'PASS pass\r\n', 'LIST\r\n', 'RETR 1\r\n']);
});
