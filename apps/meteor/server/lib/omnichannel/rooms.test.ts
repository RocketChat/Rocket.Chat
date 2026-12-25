import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const hasPermissionAsync = sinon.stub();
const saveRoomById = sinon.stub();
const findByScope = sinon.stub();

describe('saveRoomInfo', () => {
	let saveRoomInfo: typeof import('./rooms').saveRoomInfo;

	before(async () => {
		mock.module('../authorization/hasPermission', { exports: { hasPermissionAsync } });
		mock.module('../../settings', { exports: { settings: { get: sinon.stub(), watch: sinon.stub(), watchMultiple: sinon.stub() } } });
		mock.module('../callbacks', { exports: { callbacks: { add: sinon.stub(), run: sinon.stub() } } });
		mock.module('../notifyListener', {
			exports: {
				notifyOnLivechatInquiryChangedByRoom: sinon.stub(),
				notifyOnSubscriptionChangedByRoomId: sinon.stub(),
				notifyOnRoomChangedById: sinon.stub(),
				notifyOnLivechatInquiryChanged: sinon.stub(),
				notifyOnSubscriptionChanged: sinon.stub(),
				notifyOnRoomChanged: sinon.stub(),
			},
		});
		mock.module('./departmentsLib', { exports: { getRequiredDepartment: sinon.stub() } });
		mock.module('./Helper', { exports: { normalizeTransferredByData: sinon.stub() } });
		mock.module('./hooks', { exports: { checkDefaultAgentOnNewRoom: sinon.stub() } });
		mock.module('./logger', { exports: { livechatLogger: { debug: sinon.stub() } } });
		mock.module('./QueueManager', { exports: { QueueManager: {} } });
		mock.module('./RoutingManager', { exports: { RoutingManager: {} } });
		mock.module('./transfer', { exports: { saveTransferHistory: sinon.stub() } });

		mockModel('LivechatRooms', { saveRoomById });
		mockModel('LivechatCustomField', { findByScope });

		({ saveRoomInfo } = await import('./rooms'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		hasPermissionAsync.reset();
		saveRoomById.reset();
		findByScope.reset();
		findByScope.returns([{ _id: 'known', label: 'Known' }]);
	});

	const roomData = () => ({ _id: 'rid', topic: 'topic', livechatData: { known: ' value ', unknown: 'value' } });

	it('should save the rest of the room but no custom fields when the user may not edit them', async () => {
		hasPermissionAsync.withArgs('uid', 'edit-livechat-room-customfields').resolves(false);

		await saveRoomInfo(roomData(), undefined, 'uid');

		expect(saveRoomById.firstCall.args).to.deep.equal([{ _id: 'rid', topic: 'topic' }]);
	});

	it('should save only the registered custom fields when the user may edit them', async () => {
		hasPermissionAsync.withArgs('uid', 'edit-livechat-room-customfields').resolves(true);

		await saveRoomInfo(roomData(), undefined, 'uid');

		expect(saveRoomById.firstCall.args).to.deep.equal([{ _id: 'rid', topic: 'topic', livechatData: { known: 'value' } }]);
	});

	it('should save the custom fields without checking permissions when no user is given', async () => {
		await saveRoomInfo(roomData());

		expect(hasPermissionAsync.called).to.be.false;
		expect(saveRoomById.firstCall.args).to.deep.equal([{ _id: 'rid', topic: 'topic', livechatData: { known: 'value' } }]);
	});
});
