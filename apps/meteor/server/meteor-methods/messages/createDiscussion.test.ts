import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeRoom, createFakeUser } from '../../../tests/mocks/data';

const canSendMessageAsync = sinon.stub();
const createRoom = sinon.stub();
const saveSystemMessage = sinon.stub();
const settingsGet = sinon.stub();

let createDiscussion: typeof import('./createDiscussion').createDiscussion;

describe('createDiscussion', () => {
	const user = createFakeUser();
	const xmppRoom = createFakeRoom({
		t: 'p',
		xmppFederation: { version: 1, role: 'host-muc', muc: 'general@conference.rc.example', origin: 'rc.example' },
	});
	const given = (enabled: boolean) => {
		settingsGet.withArgs('Discussion_enabled').returns(true);
		settingsGet.withArgs('XMPP_Server_Enabled').returns(enabled);
		settingsGet.withArgs('XMPP_Server_Domain').returns('rc.example');
	};
	const startDiscussion = () => createDiscussion(user._id, { prid: xmppRoom._id, t_name: 'topic', users: [] });

	before(async () => {
		mock.module('@rocket.chat/abac', { exports: { AbacContractError: class extends Error {} } });
		mock.module('@rocket.chat/core-services', { exports: { ClientSafeError, Message: { saveSystemMessage }, ServiceClass: class {} } });
		mock.module('../../hooks/messages/afterSaveMessage', { exports: { afterSaveMessageAsync: sinon.stub() } });
		mock.module('../../lib/authorization/canSendMessage', { exports: { canSendMessageAsync } });
		mock.module('../../lib/authorization/hasPermission', { exports: { hasAtLeastOnePermissionAsync: async () => true } });
		mock.module('../../lib/i18n', { exports: { i18n: {} } });
		mock.module('../../lib/messages/attachMessage', { exports: { attachMessage: sinon.stub() } });
		mock.module('../../lib/messages/sendMessage', { exports: { sendMessage: sinon.stub() } });
		mock.module('../../lib/rooms/createRoom', { exports: { createRoom } });
		mock.module('../../lib/rooms/roomCoordinator', {
			exports: { roomCoordinator: { getRoomDirectives: () => ({ getDiscussionType: async () => 'p' }) } },
		});
		mock.module('../../settings', { exports: { settings: { get: settingsGet } } });
		mockModel('Users', { findOneById: async () => user });
		mockModel('Subscriptions', { countByRoomIdAndUserId: async () => 1 });
		({ createDiscussion } = await import('./createDiscussion'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		settingsGet.reset();
		createRoom.reset();
		createRoom.resolves({ _id: 'discussion' });
		saveSystemMessage.reset();
		canSendMessageAsync.resolves(xmppRoom);
	});

	it('refuses to start a discussion in an XMPP room while XMPP is off (configuration-and-lifecycle R16)', async () => {
		given(false);

		await expect(startDiscussion()).to.be.rejectedWith('error-xmpp-federation-disabled');

		expect(createRoom.called).to.equal(false);
		expect(saveSystemMessage.called).to.equal(false);
	});

	it('starts a discussion in an XMPP room while XMPP is on', async () => {
		given(true);

		await startDiscussion();

		expect(createRoom.calledOnce).to.equal(true);
		expect(saveSystemMessage.calledOnce).to.equal(true);
	});
});
