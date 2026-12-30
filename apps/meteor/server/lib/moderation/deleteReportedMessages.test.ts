import { after, before, describe, it, mock } from 'node:test';

import type { IMessage, IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const broadcast = sinon.stub().resolves();
const deleteMany = sinon.stub().resolves();

let deleteReportedMessages: typeof import('./deleteReportedMessages').deleteReportedMessages;

describe('deleteReportedMessages', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { api: { broadcast } } });
		mock.module('../../settings', { exports: { settings: { get: () => false } } });
		mock.module('../media/file-upload', { exports: { FileUpload: { getStore: () => ({ deleteById: sinon.stub() }) } } });
		mockModel('Messages', { deleteMany });
		mockModel('ReadReceipts', { removeByMessageIds: sinon.stub().resolves() });
		mockModel('ReadReceiptsArchive', { removeByMessageIds: sinon.stub().resolves() });
		({ deleteReportedMessages } = await import('./deleteReportedMessages'));
	});

	after(() => mock.restoreAll());

	it('should tell each room once about its own deleted messages, in order', async () => {
		const messages = [
			{ _id: 'm1', rid: 'room-1' },
			{ _id: 'm2', rid: 'room-2' },
			{ _id: 'm3', rid: 'room-1' },
		] as IMessage[];

		await deleteReportedMessages(messages, { _id: 'uid' } as IUser);

		expect(deleteMany.firstCall.args[0]).to.deep.equal({ _id: { $in: ['m1', 'm2', 'm3'] } });
		expect(broadcast.args.map(([event, rid, { rid: payloadRid, ids }]) => ({ event, rid, payloadRid, ids }))).to.deep.equal([
			{ event: 'notify.deleteMessageBulk', rid: 'room-1', payloadRid: 'room-1', ids: ['m1', 'm3'] },
			{ event: 'notify.deleteMessageBulk', rid: 'room-2', payloadRid: 'room-2', ids: ['m2'] },
		]);
	});
});
