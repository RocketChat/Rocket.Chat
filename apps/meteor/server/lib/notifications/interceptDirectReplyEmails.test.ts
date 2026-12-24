import net from 'node:net';
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import type { ParsedMail } from 'mailparser';

import type { POP3Helper as POP3HelperType } from './interceptDirectReplyEmails';

const settingValues: Record<string, unknown> = {
	Direct_Reply_Port: 110,
	Direct_Reply_Host: 'mail.example',
	Direct_Reply_IgnoreTLS: true,
	Direct_Reply_Username: 'user',
	Direct_Reply_Password: 'pass',
};

const replyWith = (charset: string, body: Buffer) =>
	Buffer.concat([
		Buffer.from(
			[
				'From: replier@example.com',
				'To: reply+message-id@example.com',
				'MIME-Version: 1.0',
				`Content-Type: text/plain; charset=${charset}`,
				'Content-Transfer-Encoding: 8bit',
				'',
				'',
			].join('\r\n'),
		),
		body,
	]);

describe('POP3Helper', () => {
	let POP3Helper: typeof POP3HelperType;
	let socket: net.Socket;
	let mailbox: Buffer;
	let receiveEmail: (email: ParsedMail) => void;

	const respond = (command: string): Buffer => {
		switch (command.trim().split(' ')[0]) {
			case 'LIST':
				return Buffer.from(`+OK\r\n1 ${mailbox.length}\r\n.\r\n`);
			case 'RETR':
				return Buffer.concat([Buffer.from('+OK\r\n'), mailbox, Buffer.from('\r\n.\r\n')]);
			default:
				return Buffer.from('+OK\r\n');
		}
	};

	before(async () => {
		mock.module('../../email/IMAPInterceptor', { exports: { IMAPInterceptor: class {} } });
		mock.module('../../settings', { exports: { settings: { get: (id: string) => settingValues[id] } } });
		mock.module('./processDirectEmail', { exports: { processDirectEmail: async (email: ParsedMail) => receiveEmail(email) } });
		mock.method(console, 'log', () => undefined);
		mock.method(net, 'createConnection', () => socket);
		({ POP3Helper } = await import('./interceptDirectReplyEmails'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		socket = new net.Socket();
		socket.write = (command: string | Uint8Array) => {
			setImmediate(() => socket.emit('data', respond(String(command))));
			return true;
		};
	});

	afterEach(() => socket.destroy());

	const receiveReply = async (email: Buffer) => {
		mailbox = email;
		const received = new Promise<ParsedMail>((resolve) => {
			receiveEmail = resolve;
		});
		new POP3Helper(5);
		socket.emit('data', Buffer.from('+OK ready\r\n'));
		return received;
	};

	it('should keep the accents and emoji of a UTF-8 reply', async () => {
		const { text } = await receiveReply(replyWith('utf-8', Buffer.from('Olá, ação 👍')));

		expect(text?.trim()).to.equal('Olá, ação 👍');
	});

	it('should decode a reply with the charset that it declares', async () => {
		const { text } = await receiveReply(replyWith('iso-8859-1', Buffer.from('Olá, ação', 'latin1')));

		expect(text?.trim()).to.equal('Olá, ação');
	});
});
