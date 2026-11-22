import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IScheduledMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const sandbox = sinon.createSandbox();
const executeSendMessage = sandbox.stub();
const hasPermission = sandbox.stub();
const findOneById = sandbox.stub();
const sendFileMessage = sandbox.stub();
const canSendMessage = sandbox.stub();
const findUpload = sandbox.stub();
const removeFileAndText = sandbox.stub();

let deliverScheduledMessage: (typeof import('./deliverScheduledMessage'))['deliverScheduledMessage'];

const item = {
	_id: 's1',
	rid: 'r1',
	u: { _id: 'u1' },
	msg: 'hi',
	status: 'sending',
} as IScheduledMessage;

const rejection = async (promise: Promise<unknown>) =>
	promise.then(
		() => expect.fail('expected a rejection'),
		(error: unknown) => error as Error & { error?: string },
	);

describe('deliverScheduledMessage', () => {
	before(async () => {
		mock.module('../../lib/authorization/hasPermission', { exports: { hasPermissionAsync: hasPermission } });
		mock.module('../../meteor-methods/messages/sendFileMessage', { exports: { sendFileMessage } });
		mock.module('../../lib/authorization/canSendMessage', { exports: { canSendMessageAsync: canSendMessage } });
		mock.module('../../meteor-methods/messages/sendMessage', { exports: { executeSendMessage } });
		mockModel('Users', { findOneById });
		mockModel('Uploads', { findOneByIdAndUserIdAndRoomId: findUpload });
		mockModel('ScheduledMessages', { removeFileAndTextById: removeFileAndText });
		({ deliverScheduledMessage } = await import('./deliverScheduledMessage'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		sandbox.reset();
		hasPermission.resolves(true);
		findOneById.resolves({ _id: 'u1', active: true, username: 'alice' });
		executeSendMessage.resolves({ _id: 'm1' });
		removeFileAndText.resolves({});
	});

	it('sends as the author when the author can still schedule', async () => {
		await deliverScheduledMessage(item);

		expect(executeSendMessage.args).to.deep.equal([['u1', { rid: 'r1', msg: 'hi' }]]);
	});

	it('posts each held file, with the text on the first one', async () => {
		findUpload.callsFake(async (_id: string) => ({ _id, name: 'stored' }));
		sendFileMessage.resolves(true);
		const withFiles = {
			...item,
			msg: 'see attached',
			files: [
				{ _id: 'f1', name: 'a.png' },
				{ _id: 'f2', name: 'b.pdf', description: 'alt' },
			],
		};

		await deliverScheduledMessage(withFiles);

		expect(
			sendFileMessage.args.map(([uid, { roomId, file, msgData }]) => [uid, roomId, file._id, file.description, msgData]),
		).to.deep.equal([
			['u1', 'r1', 'f1', undefined, { msg: 'see attached' }],
			['u1', 'r1', 'f2', 'alt', { msg: '' }],
		]);
		expect(canSendMessage.args).to.deep.equal([['r1', { uid: 'u1', username: 'alice', type: undefined }]]);
		expect(executeSendMessage.called).to.be.false;
	});

	it('drops each posted file from the item, so a retry after a failed file does not post the earlier ones again', async () => {
		findUpload.callsFake(async (_id: string) => ({ _id, name: 'stored' }));
		sendFileMessage.onFirstCall().resolves(true);
		sendFileMessage.onSecondCall().rejects(new Error('error-file-too-large'));
		const files = [
			{ _id: 'f1', name: 'a.png' },
			{ _id: 'f2', name: 'b.pdf' },
		];

		expect((await rejection(deliverScheduledMessage({ ...item, files }))).message).to.include('error-file-too-large');
		expect(removeFileAndText.args).to.deep.equal([['s1', 'f1']]);
	});

	it('posts no file when the author can no longer send to the room', async () => {
		canSendMessage.rejects(new Error('error-not-allowed'));

		expect((await rejection(deliverScheduledMessage({ ...item, files: [{ _id: 'f1', name: 'a.png' }] }))).message).to.include(
			'error-not-allowed',
		);
		expect(sendFileMessage.called).to.be.false;
	});

	it('keeps the file on the item when the room refuses it', async () => {
		findUpload.callsFake(async (_id: string) => ({ _id, name: 'stored' }));
		sendFileMessage.resolves(false);

		expect((await rejection(deliverScheduledMessage({ ...item, files: [{ _id: 'f1', name: 'a.png' }] }))).message).to.include(
			'error-not-allowed',
		);
		expect(removeFileAndText.called).to.be.false;
	});

	it('reports a posted file it could not drop from the item as interrupted, so a plain retry does not post it again', async () => {
		findUpload.callsFake(async (_id: string) => ({ _id, name: 'stored' }));
		sendFileMessage.resolves(true);
		removeFileAndText.rejects(new Error('connection lost'));

		expect((await rejection(deliverScheduledMessage({ ...item, files: [{ _id: 'f1', name: 'a.png' }] }))).error).to.equal(
			'error-scheduled-message-interrupted',
		);
	});

	it('does not post when a held file is gone', async () => {
		findUpload.resolves(null);

		expect((await rejection(deliverScheduledMessage({ ...item, files: [{ _id: 'f1', name: 'a.png' }] }))).message).to.include(
			'error-scheduled-message-file-missing',
		);
		expect(sendFileMessage.called).to.be.false;
	});

	it('does not send after the author lost the schedule-message permission', async () => {
		hasPermission.resolves(false);

		expect((await rejection(deliverScheduledMessage(item))).message).to.include('error-not-allowed');
		expect(hasPermission.args).to.deep.equal([['u1', 'schedule-message', 'r1']]);
		expect(executeSendMessage.called).to.be.false;
	});

	it('does not send for a deactivated author', async () => {
		findOneById.resolves({ _id: 'u1', active: false });

		expect((await rejection(deliverScheduledMessage(item))).message).to.include('error-invalid-user');
		expect(executeSendMessage.called).to.be.false;
	});
});
