import { before, beforeEach, describe, it, mock } from 'node:test';

import type { IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const sandbox = sinon.createSandbox();

const Message = { saveSystemMessage: sandbox.stub() };
const Room = { beforeNameChange: sandbox.stub() };
const ClientSafeError = class extends Error {};
const Rooms = {
	findOneById: sandbox.stub(),
	setFnameById: sandbox.stub(),
	setNameById: sandbox.stub(),
};
const Subscriptions = {
	updateFnameByRoomId: sandbox.stub(),
	updateNameAndAlertByRoomId: sandbox.stub(),
};
const Integrations = { updateRoomName: sandbox.stub() };
const callbacks = { run: sandbox.stub() };
const checkUsernameAvailability = sandbox.stub();
const notifyOnIntegrationChangedByChannels = sandbox.stub();
const notifyOnSubscriptionChangedByRoomId = sandbox.stub();
const getValidRoomName = sandbox.stub();
const settingsGet = sandbox.stub();

let saveRoomName: typeof import('./saveRoomName').saveRoomName;

before(async () => {
	mock.module('@rocket.chat/core-services', { exports: { Message, Room, ClientSafeError } });
	mock.module('@rocket.chat/core-typings', { exports: { isRoomNativeFederated: () => false } });
	mock.module('../../../settings', { exports: { settings: { get: settingsGet } } });
	mock.module('../../callbacks', { exports: { callbacks } });
	mock.module('../../notifyListener', {
		exports: { notifyOnIntegrationChangedByChannels, notifyOnSubscriptionChangedByRoomId },
	});
	mock.module('../../users/checkUsernameAvailability', { exports: { checkUsernameAvailability } });
	mock.module('../../utils/lib/getValidRoomName', { exports: { getValidRoomName } });
	mock.module('../roomCoordinator', {
		exports: { roomCoordinator: { getRoomDirectives: () => ({ preventRenaming: () => false }) } },
	});

	({ saveRoomName } = await import('./saveRoomName'));
});

const user = { _id: 'user-id', username: 'user', name: 'User' } as IUser;
const room = { _id: 'room-id', name: 'old-name', t: 'c' };

beforeEach(() => {
	sandbox.reset();
	mockModel('Rooms', Rooms);
	mockModel('Subscriptions', Subscriptions);
	mockModel('Integrations', Integrations);

	Rooms.findOneById.resolves({ ...room });
	Rooms.setNameById.resolves({ modifiedCount: 1 });
	Subscriptions.updateNameAndAlertByRoomId.resolves({ modifiedCount: 1 });
	Integrations.updateRoomName.resolves({ modifiedCount: 1 });
	Message.saveSystemMessage.resolves(undefined);
	Room.beforeNameChange.resolves(undefined);
	callbacks.run.resolves(undefined);
	checkUsernameAvailability.resolves(true);
	getValidRoomName.resolves('new-name');
	settingsGet.withArgs('Hide_System_Messages').returns([]);
});

describe('saveRoomName unread alert behavior', () => {
	it('suppresses the alert when the room hides rename messages but persists the message', async () => {
		Rooms.findOneById.resolves({ ...room, sysMes: ['r'] });

		await saveRoomName('room-id', 'New name', user);

		expect(Subscriptions.updateNameAndAlertByRoomId.calledOnceWith('room-id', 'new-name', 'New name', false)).to.be.true;
		expect(Message.saveSystemMessage.calledOnceWith('r', 'room-id', 'New name', user)).to.be.true;
	});

	it('falls back to the global setting when room.sysMes is absent', async () => {
		settingsGet.withArgs('Hide_System_Messages').returns(['r']);

		await saveRoomName('room-id', 'New name', user);

		expect(Subscriptions.updateNameAndAlertByRoomId.calledOnceWith('room-id', 'new-name', 'New name', false)).to.be.true;
		expect(Message.saveSystemMessage.calledOnceWith('r', 'room-id', 'New name', user)).to.be.true;
	});

	it('uses an explicit empty room.sysMes array instead of the global setting', async () => {
		settingsGet.withArgs('Hide_System_Messages').returns(['r']);
		Rooms.findOneById.resolves({ ...room, sysMes: [] });

		await saveRoomName('room-id', 'New name', user);

		expect(Subscriptions.updateNameAndAlertByRoomId.calledOnceWith('room-id', 'new-name', 'New name', true)).to.be.true;
		expect(Message.saveSystemMessage.calledOnceWith('r', 'room-id', 'New name', user)).to.be.true;
	});

	it('creates the alert and persists the message when rename messages are enabled', async () => {
		await saveRoomName('room-id', 'New name', user);

		expect(Subscriptions.updateNameAndAlertByRoomId.calledOnceWith('room-id', 'new-name', 'New name', true)).to.be.true;
		expect(Message.saveSystemMessage.calledOnceWith('r', 'room-id', 'New name', user)).to.be.true;
	});

	it('suppresses the alert and message when sendMessage is false', async () => {
		await saveRoomName('room-id', 'New name', user, false);

		expect(Subscriptions.updateNameAndAlertByRoomId.calledOnceWith('room-id', 'new-name', 'New name', false)).to.be.true;
		expect(Message.saveSystemMessage.called).to.be.false;
	});
});
