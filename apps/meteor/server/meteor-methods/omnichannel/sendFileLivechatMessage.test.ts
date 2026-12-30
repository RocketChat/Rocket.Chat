import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const withGuestHistoryWriteLease = sinon.stub();
const expireUpload = sinon.stub();
const getMessageByFileId = sinon.stub();
const getVisitorByToken = sinon.stub();
const findOneOpenByRoomIdAndVisitorToken = sinon.stub();
const sendMessageLivechat = sinon.stub();

let sendFileLivechatMessage: typeof import('./sendFileLivechatMessage').sendFileLivechatMessage;

describe('sendFileLivechatMessage', () => {
	before(async () => {
		mock.module('../../lib/omnichannel/guestHistoryWriteLease', { exports: { withGuestHistoryWriteLease } });
		mock.module('./sendMessageLivechat', { exports: { sendMessageLivechat } });
		mock.module('../../lib/media/file-upload', {
			exports: {
				FileUpload: {
					getPath: sinon.stub().returns('/file/url'),
					resizeImagePreview: sinon.stub().resolves(undefined),
				},
			},
		});

		({ sendFileLivechatMessage } = await import('./sendFileLivechatMessage'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('LivechatVisitors', { getVisitorByToken });
		mockModel('LivechatRooms', { findOneOpenByRoomIdAndVisitorToken });
		mockModel('Uploads', { expireById: expireUpload });
		mockModel('Messages', { getMessageByFileId });
	});

	const file = { _id: 'upload-one', name: 'file.txt', type: 'text/plain', size: 3, _updatedAt: new Date() };

	beforeEach(() => {
		withGuestHistoryWriteLease.reset();
		withGuestHistoryWriteLease.callsFake(async (_token, operation) => operation());
		expireUpload.reset();
		expireUpload.resolves();
		getMessageByFileId.reset();
		getVisitorByToken.reset();
		findOneOpenByRoomIdAndVisitorToken.reset();
		sendMessageLivechat.reset();
		getVisitorByToken.resolves({ _id: 'visitor-one', token: 'visitor-token' });
		findOneOpenByRoomIdAndVisitorToken.resolves({ _id: 'room-one' });
		sendMessageLivechat.resolves({ _id: 'saved-message', newRoom: false, showConnecting: false });
	});

	it('sends the file message and keeps the upload when the room is still open', async () => {
		expect(await sendFileLivechatMessage({ roomId: 'room-one', visitorToken: 'visitor-token', file })).to.have.property(
			'_id',
			'saved-message',
		);
		expect(getMessageByFileId.notCalled).to.be.true;

		expect(findOneOpenByRoomIdAndVisitorToken.calledOnceWithExactly('room-one', 'visitor-token')).to.be.true;
		expect(sendMessageLivechat.calledOnce).to.be.true;
		expect(sendMessageLivechat.firstCall.args[0].message.file._id).to.equal('upload-one');
		expect(expireUpload.notCalled).to.be.true;
	});

	it('reports a prevented send and expires the upload when only room flags were returned', async () => {
		sendMessageLivechat.resolves({ newRoom: false, showConnecting: false });
		getMessageByFileId.resolves(null);

		expect(await sendFileLivechatMessage({ roomId: 'room-one', visitorToken: 'visitor-token', file })).to.be.false;
		expect(getMessageByFileId.calledOnceWithExactly(file._id)).to.be.true;
		expect(expireUpload.calledOnceWithExactly(file._id)).to.be.true;
	});

	it('keeps a saved attachment if the sender omitted the message id', async () => {
		sendMessageLivechat.resolves({ newRoom: true, showConnecting: false });
		getMessageByFileId.resolves({ _id: 'saved-message' });

		expect(await sendFileLivechatMessage({ roomId: 'room-one', visitorToken: 'visitor-token', file })).to.deep.equal({
			_id: 'saved-message',
			newRoom: true,
			showConnecting: false,
		});
		expect(expireUpload.notCalled).to.be.true;
	});

	it('keeps the upload when a post-save hook rejects after message insertion', async () => {
		sendMessageLivechat.rejects(new Error('hook failed'));
		getMessageByFileId.resolves({ _id: 'saved-message' });

		await expect(sendFileLivechatMessage({ roomId: 'room-one', visitorToken: 'visitor-token', file })).to.be.rejectedWith('hook failed');
		expect(getMessageByFileId.calledOnceWithExactly(file._id)).to.be.true;
		expect(expireUpload.notCalled).to.be.true;
	});

	it('expires the upload when the send failed before message insertion', async () => {
		sendMessageLivechat.rejects(new Error('send failed'));
		getMessageByFileId.resolves(null);

		await expect(sendFileLivechatMessage({ roomId: 'room-one', visitorToken: 'visitor-token', file })).to.be.rejectedWith('send failed');
		expect(expireUpload.calledOnceWithExactly(file._id)).to.be.true;
	});

	it('expires the stored upload when the guest history was removed after the file was stored', async () => {
		findOneOpenByRoomIdAndVisitorToken.resolves(null);

		expect(await sendFileLivechatMessage({ roomId: 'room-one', visitorToken: 'visitor-token', file })).to.be.false;

		expect(expireUpload.calledOnceWithExactly('upload-one')).to.be.true;
		expect(sendMessageLivechat.notCalled).to.be.true;
	});

	it('expires the stored upload when the visitor no longer exists', async () => {
		getVisitorByToken.resolves(null);

		expect(await sendFileLivechatMessage({ roomId: 'room-one', visitorToken: 'visitor-token', file })).to.be.false;

		expect(findOneOpenByRoomIdAndVisitorToken.notCalled).to.be.true;
		expect(expireUpload.calledOnceWithExactly('upload-one')).to.be.true;
		expect(sendMessageLivechat.notCalled).to.be.true;
	});

	it('expires the stored upload if cleanup blocks the write before the room lookup', async () => {
		withGuestHistoryWriteLease.rejects(new Error('invalid-token'));

		await expect(sendFileLivechatMessage({ roomId: 'room-one', visitorToken: 'visitor-token', file })).to.be.rejectedWith('invalid-token');
		expect(getVisitorByToken.notCalled).to.be.true;
		expect(sendMessageLivechat.notCalled).to.be.true;
		expect(expireUpload.calledOnceWithExactly('upload-one')).to.be.true;
	});

	it('propagates a failure to expire the rejected upload', async () => {
		findOneOpenByRoomIdAndVisitorToken.resolves(null);
		expireUpload.rejects(new Error('database unavailable'));

		await expect(sendFileLivechatMessage({ roomId: 'room-one', visitorToken: 'visitor-token', file })).to.be.rejectedWith(
			'database unavailable',
		);
		expect(sendMessageLivechat.notCalled).to.be.true;
	});
});
