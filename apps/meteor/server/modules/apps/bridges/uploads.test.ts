import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const findOneById = sinon.stub();
const findOneOpenByRoomIdAndVisitorToken = sinon.stub();
const insert = sinon.stub();
const sendFileMessage = sinon.stub();
const sendFileLivechatMessage = sinon.stub();
const getSetting = sinon.stub();

let AppUploadBridge: any;

const orchestrator = {
	debugLog: () => undefined,
	getConverters: () => ({ get: () => ({ convertToApp: (file: unknown) => file }) }),
};

const buffer = Buffer.from('x');
const baseDetails = { name: 'f.txt', size: 1, type: '', rid: 'room-id', userId: 'user-id' };

describe('AppUploadBridge.createUpload', () => {
	before(async () => {
		mock.module('@rocket.chat/apps/dist/server/bridges/UploadBridge', { exports: { UploadBridge: class {} } });
		mock.module('../../../../ee/lib/misc/determineFileType', { exports: { determineFileType: () => 'text/plain' } });
		mock.module('../../../lib/media/file-upload', { exports: { FileUpload: { getStore: () => ({ insert }) } } });
		mock.module('../../../meteor-methods/messages/sendFileMessage', { exports: { sendFileMessage } });
		mock.module('../../../meteor-methods/omnichannel/sendFileLivechatMessage', { exports: { sendFileLivechatMessage } });
		mock.module('../../../settings', { exports: { settings: { get: getSetting } } });
		({ AppUploadBridge } = await import('./uploads'));
	});

	after(() => mock.restoreAll());

	let bridge: any;

	before(() => {
		mockModel('Messages', { findOneById });
		mockModel('LivechatRooms', { findOneOpenByRoomIdAndVisitorToken });
	});

	beforeEach(() => {
		for (const stub of [findOneById, findOneOpenByRoomIdAndVisitorToken, insert, sendFileMessage, sendFileLivechatMessage, getSetting]) {
			stub.reset();
		}
		insert.resolves({ _id: 'file-id' });
		getSetting.withArgs('Threads_enabled').returns(true);
		bridge = new AppUploadBridge(orchestrator);
	});

	const expectNoUpload = () => {
		expect(insert.called).to.be.false;
		expect(sendFileMessage.called).to.be.false;
		expect(sendFileLivechatMessage.called).to.be.false;
	};

	describe('createVisitorUpload', () => {
		const details = { filename: 'f.txt', rid: 'room-id', visitorToken: 'visitor-token', caption: 'A caption' };
		const file = { _id: 'file-id' };
		const sent = { _id: 'message-id', rid: details.rid, newRoom: false };

		beforeEach(() => {
			getSetting.withArgs('Livechat_fileupload_enabled').returns(true);
			getSetting.withArgs('FileUpload_Enabled').returns(true);
			sendFileLivechatMessage.resolves(sent);
			findOneOpenByRoomIdAndVisitorToken.withArgs(details.rid, details.visitorToken).resolves({ v: { _id: 'visitor' } });
			findOneById.withArgs(sent._id).resolves({
				...sent,
				u: { _id: 'visitor' },
				token: details.visitorToken,
				msg: details.caption,
				file,
				files: [file],
				attachments: [{}],
			});
		});

		it('returns both IDs for one captioned visitor message', async () => {
			expect(await bridge.createVisitorUpload(details, buffer)).to.deep.equal({ uploadId: file._id, messageId: sent._id });
			sinon.assert.calledOnceWithExactly(sendFileLivechatMessage, {
				roomId: details.rid,
				visitorToken: details.visitorToken,
				file,
				msgData: { msg: details.caption },
			});
			sinon.assert.notCalled(sendFileMessage);
		});

		it('does not report success or resend when the message cannot be read back', async () => {
			findOneById.withArgs(sent._id).resolves(null);
			const error = await bridge.createVisitorUpload(details, buffer).catch((reason: unknown) => reason);
			expect(error).to.be.instanceOf(Error);
			sinon.assert.calledOnce(insert);
			sinon.assert.calledOnce(sendFileLivechatMessage);
		});
	});

	it('passes msgData.tmid to sendFileMessage when threadId is set', async () => {
		findOneById.resolves({ _id: 'tm1', rid: 'room-id' });
		await bridge.createUpload({ ...baseDetails, threadId: 'tm1' }, buffer, 'app-id');
		expect(sendFileMessage.firstCall.args[1]).to.deep.equal({ roomId: 'room-id', file: { _id: 'file-id' }, msgData: { tmid: 'tm1' } });
		expect(insert.firstCall.args[0]).to.not.have.property('threadId');
	});

	it('passes no msgData without threadId', async () => {
		await bridge.createUpload({ ...baseDetails }, buffer, 'app-id');
		expect(sendFileMessage.firstCall.args[1]).to.not.have.property('msgData');
		expect(findOneById.called).to.be.false;
	});

	it('throws when the parent message is in another room', async () => {
		findOneById.resolves({ _id: 'tm1', rid: 'other-room' });
		await expect(bridge.createUpload({ ...baseDetails, threadId: 'tm1' }, buffer, 'app-id')).to.be.rejectedWith(Error);
		expectNoUpload();
	});

	it('throws when the parent message does not exist', async () => {
		findOneById.resolves(null);
		await expect(bridge.createUpload({ ...baseDetails, threadId: 'tm1' }, buffer, 'app-id')).to.be.rejectedWith(Error);
		expectNoUpload();
	});

	it('throws when threads are disabled', async () => {
		getSetting.withArgs('Threads_enabled').returns(false);
		findOneById.resolves({ _id: 'tm1', rid: 'room-id' });
		await expect(bridge.createUpload({ ...baseDetails, threadId: 'tm1' }, buffer, 'app-id')).to.be.rejectedWith(Error);
		expectNoUpload();
	});

	it('sends a visitor upload as a livechat message without userId', async () => {
		await bridge.createUpload({ ...baseDetails, visitorToken: 'vtok' }, buffer, 'app-id');
		expect(insert.firstCall.args[0]).to.not.have.property('userId');
		expect(sendFileLivechatMessage.firstCall.args[0]).to.deep.equal({ roomId: 'room-id', visitorToken: 'vtok', file: { _id: 'file-id' } });
		expect(sendFileMessage.called).to.be.false;
	});

	it('throws when a visitor upload sets threadId', async () => {
		const { userId, ...visitorDetails } = baseDetails;
		await expect(bridge.createUpload({ ...visitorDetails, visitorToken: 'vtok', threadId: 'tm1' }, buffer, 'app-id')).to.be.rejectedWith(
			Error,
		);
		expectNoUpload();
	});
});
