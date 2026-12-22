import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeMessage, createFakeUser } from '../../../tests/mocks/data';

const models = {
	Messages: { findOneById: sinon.stub(), setBlocksById: sinon.stub() },
	Uploads: { findByIds: sinon.stub() },
	LivechatRooms: { updateEmailThreadByRoomId: sinon.stub() },
	Rooms: { findOneById: sinon.stub() },
	Users: { findOneById: sinon.stub() },
};
const inboxes = new Map();
const sendMessage = sinon.stub();
const notifyOnMessageChange = sinon.stub();
const getBuffer = sinon.stub();
const callbacksAdd = sinon.stub();
const slashCommandsAdd = sinon.stub();

let sendTestEmailToInbox: any;
let replyByEmail: any;
let sendEmailAttachment: any;

const rocketCat = createFakeUser({ _id: 'rocket.cat', username: 'rocket.cat' });
const agent = { _id: 'agent1', username: 'agent' };
const servedBy = { _id: 'servedBy1' };

const room = {
	_id: 'room1',
	open: true,
	servedBy,
	email: { inbox: 'support@test', replyTo: 'jane@test', subject: 'Order', thread: ['<m1@mail>', '<m2@mail>'] },
};

const createInbox = () => ({
	smtp: { sendMail: sinon.stub().resolves({ messageId: '<reply@mail>' }) },
	config: { email: 'support@test', senderInfo: 'Support Team' },
});

const quote = (msgId: string, text: string) => `[ ](https://open.test/live/room1?msg=${msgId}) ${text}`;

const flush = () => new Promise(setImmediate);

const resetStubs = () => {
	for (const stub of [...Object.values(models).flatMap((model) => Object.values(model)), sendMessage, notifyOnMessageChange, getBuffer]) {
		stub.reset();
	}
	inboxes.clear();
	models.Users.findOneById.withArgs('rocket.cat').resolves(rocketCat);
};

describe('EmailInbox_Outgoing', () => {
	before(async () => {
		mock.module('./EmailInbox', { exports: { inboxes } });
		mock.module('./logger', { exports: { logger: { info: sinon.stub(), error: sinon.stub() } } });
		mock.module('../../lib/callbacks', { exports: { callbacks: { add: callbacksAdd, priority: { LOW: 1 } } } });
		mock.module('../../lib/media/file-upload', { exports: { FileUpload: { getBuffer } } });
		mock.module('../../lib/messages/sendMessage', { exports: { sendMessage } });
		mock.module('../../lib/notifyListener', { exports: { notifyOnMessageChange } });
		mock.module('../../lib/utils/slashCommand', { exports: { slashCommands: { add: slashCommandsAdd } } });
		mock.module('../../settings', { exports: { settings: { get: sinon.stub() } } });
		({ sendTestEmailToInbox } = await import('./EmailInbox_Outgoing'));

		[, replyByEmail] = callbacksAdd.firstCall.args;
		[{ callback: sendEmailAttachment }] = slashCommandsAdd.firstCall.args;
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Messages', models.Messages);
		mockModel('Uploads', models.Uploads);
		mockModel('LivechatRooms', models.LivechatRooms);
		mockModel('Rooms', models.Rooms);
		mockModel('Users', models.Users);
	});

	describe('reply by email', () => {
		let inbox: ReturnType<typeof createInbox>;
		const originalEmail = createFakeMessage({
			_id: 'original',
			msg: 'Where is my order?\nThanks',
			email: { messageId: '<m2@mail>', references: ['<m1@mail>'] },
		} as Partial<IMessage>);

		beforeEach(() => {
			resetStubs();
			inbox = createInbox();
			inboxes.set('support@test', inbox);
			models.Messages.findOneById.withArgs('original').resolves(originalEmail);
		});

		it('should leave messages from rooms without an email inbox unchanged', async () => {
			const message = createFakeMessage({ msg: quote('original', 'Hi') });

			expect(await replyByEmail(structuredClone(message), { room: { _id: 'room1' } })).to.deep.equal(message);
			expect(models.Users.findOneById.called).to.be.false;
		});

		it('should leave the message unchanged when the rocket.cat user does not exist', async () => {
			models.Users.findOneById.reset();
			const message = createFakeMessage({ msg: quote('original', 'Hi'), u: agent });

			expect(await replyByEmail(structuredClone(message), { room })).to.deep.equal(message);
			expect(inbox.smtp.sendMail.called).to.be.false;
		});

		it('should leave a message that quotes no email unchanged', async () => {
			const message = createFakeMessage({ msg: 'Just a chat message', u: agent });

			expect(await replyByEmail(structuredClone(message), { room })).to.deep.equal(message);
			expect(inbox.smtp.sendMail.called).to.be.false;
		});

		it('should offer to send the files of an agent message by email', async () => {
			const message = createFakeMessage({
				_id: 'withFiles',
				files: [{ _id: 'f1', name: 'a.pdf', type: 'application/pdf', format: 'PDF', size: 10 }],
				u: agent,
			});

			await replyByEmail(message, { room });

			const [sender, offer, offerRoom, options] = sendMessage.firstCall.args;
			expect(sender).to.equal(rocketCat);
			expect(offer).to.have.property('msg', '');
			expect(offer).to.not.have.property('attachments');
			expect(offer.blocks).to.have.lengthOf(1);
			expect(offer.blocks[0]).to.include({ type: 'actions', appId: 'email-inbox-core' });
			expect(offer.blocks[0].elements[0]).to.include({
				type: 'button',
				actionId: 'send-attachment',
				value: 'withFiles',
				appId: 'email-inbox-core',
			});
			expect(offerRoom).to.equal(room);
			expect(options).to.deep.equal({ upsert: true });
		});

		it('should not offer to send the files that rocket.cat posted', async () => {
			const message = createFakeMessage({
				files: [{ _id: 'f1', name: 'a.pdf', type: 'application/pdf', format: 'PDF', size: 10 }],
				u: { _id: 'rocket.cat', username: 'rocket.cat' },
			});

			await replyByEmail(message, { room });

			expect(sendMessage.called).to.be.false;
		});

		it('should email the quoted reply in the original thread and show it as an email', async () => {
			const message = createFakeMessage({ _id: 'reply', msg: quote('original', 'It ships today'), u: agent, urls: [] });

			const result = await replyByEmail(message, { room });
			await flush();

			expect(inbox.smtp.sendMail.calledOnce).to.be.true;
			expect(inbox.smtp.sendMail.firstCall.args[0]).to.deep.equal({
				from: { name: 'Support Team', address: 'support@test' },
				text: 'It ships today',
				inReplyTo: '<m2@mail>',
				references: ['<m1@mail>', '<m2@mail>'],
				to: 'jane@test',
				subject: 'Order',
			});
			expect(models.LivechatRooms.updateEmailThreadByRoomId.calledOnceWith('room1', '<reply@mail>')).to.be.true;
			expect(result).to.include({ msg: 'It ships today', groupable: false });
			expect(result).to.not.have.property('urls');
			expect(result.blocks.map((block: any) => block.text?.text ?? block.elements[0].text)).to.deep.equal([
				'**To:** jane@test\n**Subject:** Order',
				'It ships today',
				'> ---\n> Where is my order?\n> Thanks',
			]);
		});

		it('should send from the bare inbox address when it has no sender name', async () => {
			inbox.config.senderInfo = '';

			await replyByEmail(createFakeMessage({ msg: quote('original', 'Hi'), u: agent }), { room });

			expect(inbox.smtp.sendMail.firstCall.args[0].from).to.equal('support@test');
		});

		it('should not email a reply to a message that did not come by email', async () => {
			models.Messages.findOneById.withArgs('chat').resolves(createFakeMessage({ _id: 'chat' }));
			const message = createFakeMessage({ msg: quote('chat', 'Hi'), u: agent });

			expect(await replyByEmail(structuredClone(message), { room })).to.deep.equal(message);
			expect(inbox.smtp.sendMail.called).to.be.false;
		});

		it('should tell the agent when the inbox is not available', async () => {
			inboxes.clear();
			const message = createFakeMessage({ _id: 'reply', msg: quote('original', 'Hi'), u: agent });

			expect(await replyByEmail(structuredClone(message), { room })).to.deep.equal(message);

			const [sender, errorMessage, target] = sendMessage.firstCall.args;
			expect(sender).to.equal(rocketCat);
			expect(errorMessage).to.include({
				rid: 'room1',
				msg: '@agent something went wrong when replying email, sorry. **Error:**: Email inbox support@test not found or disabled.',
			});
			expect(target).to.deep.equal({ _id: 'room1' });
		});

		it('should tell the agent when the SMTP server rejects the reply', async () => {
			inbox.smtp.sendMail.rejects(new Error('550 mailbox unavailable'));

			await replyByEmail(createFakeMessage({ _id: 'reply', msg: quote('original', 'Hi'), u: agent }), { room });
			await flush();

			expect(sendMessage.firstCall.args[1].msg).to.equal(
				'@agent something went wrong when replying email, sorry. **Error:**: 550 mailbox unavailable',
			);
			expect(models.LivechatRooms.updateEmailThreadByRoomId.called).to.be.false;
		});
	});

	describe('/sendEmailAttachment', () => {
		let inbox: ReturnType<typeof createInbox>;
		const fileMessage = createFakeMessage({
			_id: 'fileMsg',
			rid: 'room1',
			u: agent,
			files: [
				{ _id: 'f1', name: 'a.pdf', type: 'application/pdf', format: 'PDF', size: 10 },
				{ _id: 'f2', name: 'b.png', type: 'image/png', format: 'PNG', size: 10 },
			],
			attachments: [{ description: 'Invoice' }, {}, { description: 'Photo' }],
		});
		const uploads = [
			{ _id: 'f1', name: 'a.pdf', type: 'application/pdf' },
			{ _id: 'f2', name: 'b.png', type: 'image/png' },
		];

		beforeEach(() => {
			resetStubs();
			inbox = createInbox();
			inboxes.set('support@test', inbox);
			models.Messages.findOneById.resolves(fileMessage);
			models.Rooms.findOneById.resolves(room);
			models.Uploads.findByIds.returns({ toArray: async () => uploads });
			getBuffer.callsFake(async (file: { name: string }) => Buffer.from(file.name));
		});

		const run = (rid = 'room1', userId = 'agent1') =>
			sendEmailAttachment({ command: 'sendEmailAttachment', params: ' fileMsg ', message: { _id: 'cmd', rid }, userId });

		it('should email the message files in the room thread and confirm it to the agent', async () => {
			await run();
			await flush();

			expect(models.Messages.findOneById.calledOnceWith('fileMsg')).to.be.true;
			expect(inbox.smtp.sendMail.firstCall.args[0]).to.deep.equal({
				from: { name: 'Support Team', address: 'support@test' },
				to: 'jane@test',
				subject: 'Order',
				text: 'Invoice\n\nPhoto',
				attachments: [
					{ content: Buffer.from('a.pdf'), contentType: 'application/pdf', filename: 'a.pdf' },
					{ content: Buffer.from('b.png'), contentType: 'image/png', filename: 'b.png' },
				],
				inReplyTo: '<m1@mail>',
				references: ['<m1@mail>', '<m2@mail>'],
			});
			expect(models.LivechatRooms.updateEmailThreadByRoomId.calledOnceWith('room1', '<reply@mail>')).to.be.true;
			const [id, blocks] = models.Messages.setBlocksById.firstCall.args;
			expect(id).to.equal('fileMsg');
			expect(blocks[0].elements[0].text).to.equal('**To:** jane@test\n**Subject:** Order');
			expect(notifyOnMessageChange.calledOnceWith({ id: 'fileMsg' })).to.be.true;
			expect(sendMessage.firstCall.args[0]).to.equal(rocketCat);
			expect(sendMessage.firstCall.args[1]).to.include({ rid: 'room1', msg: '@agent Attachment was sent successfully' });
		});

		it('should email the files for the agent serving the room', async () => {
			await run('room1', 'servedBy1');

			expect(inbox.smtp.sendMail.calledOnce).to.be.true;
		});

		it('should send nothing for a message of another room', async () => {
			await run('room2');

			expect(inbox.smtp.sendMail.called).to.be.false;
			expect(models.Messages.setBlocksById.called).to.be.false;
		});

		it('should send nothing for someone who neither sent the files nor serves the room', async () => {
			await run('room1', 'stranger');

			expect(inbox.smtp.sendMail.called).to.be.false;
			expect(models.Messages.setBlocksById.called).to.be.false;
			expect(sendMessage.called).to.be.false;
		});

		it('should send nothing for a room that is closed', async () => {
			models.Rooms.findOneById.resolves({ ...room, open: false });

			await run();

			expect(inbox.smtp.sendMail.called).to.be.false;
			expect(models.Messages.setBlocksById.called).to.be.false;
		});

		it('should leave the file message alone and say so when the inbox refuses the email', async () => {
			inbox.smtp.sendMail.rejects(new Error('550 mailbox unavailable'));

			expect(await run()).to.equal(undefined);
			await flush();

			expect(models.Messages.setBlocksById.called).to.be.false;
			expect(models.LivechatRooms.updateEmailThreadByRoomId.called).to.be.false;
			expect(notifyOnMessageChange.called).to.be.false;
			expect(sendMessage.calledOnce).to.be.true;
			expect(sendMessage.firstCall.args[1].msg).to.include('550 mailbox unavailable');
		});

		it('should email only the files that still have content', async () => {
			getBuffer.withArgs(uploads[0]).resolves(undefined);

			await run();

			expect(inbox.smtp.sendMail.firstCall.args[0].attachments.map((a: { filename: string }) => a.filename)).to.deep.equal(['b.png']);
		});

		it('should email the single file of a message without a file list', async () => {
			models.Messages.findOneById.resolves({ ...fileMessage, files: undefined, file: { _id: 'f2', name: 'b.png', type: 'image/png' } });

			await run();

			expect(models.Uploads.findByIds.calledOnceWith(['f2'])).to.be.true;
		});

		it('should send nothing when no file has content', async () => {
			getBuffer.resolves(undefined);

			await run();

			expect(inbox.smtp.sendMail.called).to.be.false;
			expect(models.Messages.setBlocksById.called).to.be.false;
		});

		it('should send nothing for a message without files', async () => {
			models.Messages.findOneById.resolves(createFakeMessage({ rid: 'room1' }));

			await run();

			expect(models.Rooms.findOneById.called).to.be.false;
			expect(inbox.smtp.sendMail.called).to.be.false;
		});

		it('should send nothing when the message room is not an email conversation', async () => {
			models.Rooms.findOneById.resolves({ _id: 'room1' });

			await run();

			expect(inbox.smtp.sendMail.called).to.be.false;
			expect(sendMessage.called).to.be.false;
		});

		it('should tell the agent when the inbox is not available', async () => {
			inboxes.clear();

			await run();

			expect(sendMessage.firstCall.args[1].msg).to.equal(
				'@agent something went wrong when replying email, sorry. **Error:**: Email inbox support@test not found or disabled.',
			);
			expect(models.Uploads.findByIds.called).to.be.false;
		});
	});

	describe('sendTestEmailToInbox', () => {
		const inboxRecord = { email: 'support@test' };

		beforeEach(resetStubs);

		it('should fail when the inbox is not running', async () => {
			await expect(sendTestEmailToInbox(inboxRecord, createFakeUser())).to.be.rejectedWith('inbox-not-found');
		});

		it('should fail when the user has no verified email address', async () => {
			const inbox = createInbox();
			inboxes.set('support@test', inbox);
			const user = createFakeUser({ emails: [{ address: 'admin@test', verified: false }] });

			await expect(sendTestEmailToInbox(inboxRecord, user)).to.be.rejectedWith('user-without-verified-email');
			expect(inbox.smtp.sendMail.called).to.be.false;
		});

		it('should send the test email to the first verified address of the user', async () => {
			const inbox = createInbox();
			inboxes.set('support@test', inbox);
			const user = createFakeUser({
				emails: [
					{ address: 'old@test', verified: false },
					{ address: 'admin@test', verified: true },
					{ address: 'other@test', verified: true },
				],
			});

			await sendTestEmailToInbox(inboxRecord, user);

			expect(inbox.smtp.sendMail.firstCall.args[0]).to.include({ to: 'admin@test', subject: 'Test of inbox configuration' });
		});
	});
});
