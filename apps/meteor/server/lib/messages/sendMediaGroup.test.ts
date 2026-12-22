import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const executeSendMessage = sinon.stub();
const sendFileMessage = sinon.stub();
const deleteMessage = sinon.stub();
const findOneByIdAndUserIdAndRoomId = sinon.stub();
const confirmTemporaryFile = sinon.stub();
const getMessageByFileIdAndUsername = sinon.stub();

const user = { _id: 'alice' } as IUser;
const main = { _id: 'main', rid: 'room', msg: 'hi' };
const files = [
	{ _id: 'a', description: 'Before' },
	{ _id: 'b', fileName: 'renamed.pdf' },
];

let sendMediaGroup: typeof import('./sendMediaGroup').sendMediaGroup;

describe('sendMediaGroup', () => {
	before(async () => {
		mock.module('../../meteor-methods/messages/sendMessage', { exports: { executeSendMessage } });
		mock.module('../../meteor-methods/messages/sendFileMessage', { exports: { sendFileMessage } });
		mock.module('../../settings', { exports: { settings: { get: () => 10 } } });
		mock.module('../logger/system', { exports: { SystemLogger: { error: sinon.stub() } } });
		mock.module('./deleteMessage', { exports: { deleteMessage } });
		({ sendMediaGroup } = await import('./sendMediaGroup'));
		mockModel('Uploads', { findOneByIdAndUserIdAndRoomId, confirmTemporaryFile });
		mockModel('Messages', { getMessageByFileIdAndUsername });
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		[
			executeSendMessage,
			sendFileMessage,
			deleteMessage,
			findOneByIdAndUserIdAndRoomId,
			confirmTemporaryFile,
			getMessageByFileIdAndUsername,
		].forEach((stub) => stub.reset());
		findOneByIdAndUserIdAndRoomId.callsFake(async (_id: string) => ({ _id, name: `${_id}.pdf`, type: 'application/pdf', size: 1 }));
		getMessageByFileIdAndUsername.callsFake(async (fileId: string) => ({ _id: `message-${fileId}` }));
		executeSendMessage.resolves(main);
		sendFileMessage.resolves(true);
	});

	it('should send the main message with the text and then each file, in order', async () => {
		const result = await sendMediaGroup(user, 'room', { mediaGroupType: 'files', msg: 'hi', files });

		expect(executeSendMessage.calledOnce).to.be.true;
		expect(executeSendMessage.firstCall.args[1]).to.deep.equal({ rid: 'room', msg: 'hi', mediaGroupType: 'files' });
		expect(sendFileMessage.args.map(([, { mediaGroupId, file }]) => [mediaGroupId, file.name, file.description])).to.deep.equal([
			['main', 'a.pdf', 'Before'],
			['main', 'renamed.pdf', undefined],
		]);
		expect(result.message).to.equal(main);
		expect(result.files.map(({ _id }) => _id)).to.deep.equal(['message-a', 'message-b']);
	});

	it('should send the files to the thread the main message ended up in', async () => {
		executeSendMessage.resolves({ ...main, tmid: 'thread' });

		await sendMediaGroup(user, 'room', { mediaGroupType: 'files', tmid: 'reply', files });

		expect(sendFileMessage.args.map(([, { msgData }]) => msgData.tmid)).to.deep.equal(['thread', 'thread']);
	});

	it('should send nothing when one of the files is not valid', async () => {
		findOneByIdAndUserIdAndRoomId.withArgs('b').resolves(null);

		await expect(sendMediaGroup(user, 'room', { mediaGroupType: 'files', files })).to.be.rejectedWith('invalid-file');
		expect(executeSendMessage.called).to.be.false;
	});

	it('should send nothing when a file is repeated', async () => {
		await expect(sendMediaGroup(user, 'room', { mediaGroupType: 'files', files: [{ _id: 'a' }, { _id: 'a' }] })).to.be.rejectedWith(
			'invalid-file',
		);
		expect(executeSendMessage.called).to.be.false;
	});

	it('should send nothing when a description is too long', async () => {
		await expect(
			sendMediaGroup(user, 'room', { mediaGroupType: 'files', files: [{ _id: 'a' }, { _id: 'b', description: 'x'.repeat(11) }] }),
		).to.be.rejectedWith('error-message-size-exceeded');
		expect(executeSendMessage.called).to.be.false;
	});

	it('should return only the files sent when one fails', async () => {
		sendFileMessage.onFirstCall().rejects(new Error('database unavailable'));

		const result = await sendMediaGroup(user, 'room', { mediaGroupType: 'files', files });

		expect(result.files.map(({ _id }) => _id)).to.deep.equal(['message-b']);
		expect(confirmTemporaryFile.args).to.deep.equal([['b', 'alice']]);
		expect(deleteMessage.called).to.be.false;
	});

	it('should remove the main message when no file could be sent', async () => {
		sendFileMessage.rejects(new Error('database unavailable'));

		await expect(sendMediaGroup(user, 'room', { mediaGroupType: 'files', files })).to.be.rejectedWith('database unavailable');
		expect(deleteMessage.calledOnceWith(main, user)).to.be.true;
	});
});
