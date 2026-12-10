import type { IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import { beforeEach, describe, it } from 'mocha';
import p from 'proxyquire';
import sinon from 'sinon';

const findRoom = sinon.stub();
const setName = sinon.stub();
const updateSubscriptionNameAndAlert = sinon.stub();
const updateIntegrationRoomName = sinon.stub();
const saveSystemMessage = sinon.stub();
const beforeNameChange = sinon.stub();
const notifySubscriptionChanged = sinon.stub();
const notifyIntegrationChanged = sinon.stub();
const runCallback = sinon.stub();
const checkUsernameAvailability = sinon.stub();
const getValidRoomName = sinon.stub();
const getSetting = sinon.stub();

const meteorErrorMock = class extends Error {};

const { saveRoomName } = p.noCallThru().load('./saveRoomName', {
	'@rocket.chat/core-services': {
		Message: { saveSystemMessage },
		Room: { beforeNameChange },
	},
	'@rocket.chat/core-typings': { isRoomNativeFederated: () => false },
	'@rocket.chat/models': {
		Integrations: { updateRoomName: updateIntegrationRoomName },
		Rooms: { findOneById: findRoom, setNameById: setName },
		Subscriptions: { updateNameAndAlertByRoomId: updateSubscriptionNameAndAlert },
	},
	'meteor/meteor': { Meteor: { Error: meteorErrorMock } },
	'../../../../server/lib/callbacks': { callbacks: { run: runCallback } },
	'../../../../server/lib/rooms/roomCoordinator': {
		roomCoordinator: { getRoomDirectives: () => ({ preventRenaming: () => false }) },
	},
	'../../../lib/server/functions/checkUsernameAvailability': { checkUsernameAvailability },
	'../../../lib/server/lib/notifyListener': {
		notifyOnIntegrationChangedByChannels: notifyIntegrationChanged,
		notifyOnSubscriptionChangedByRoomId: notifySubscriptionChanged,
	},
	'../../../settings/server/cached': { settings: { get: getSetting } },
	'../../../utils/server/lib/getValidRoomName': { getValidRoomName },
});

const user = { _id: 'user-id', username: 'user', name: 'User' } as IUser;
const room = { _id: 'room-id', name: 'old-name', t: 'c', sysMes: [] as string[] };

beforeEach(() => {
	for (const stub of [
		findRoom,
		setName,
		updateSubscriptionNameAndAlert,
		updateIntegrationRoomName,
		saveSystemMessage,
		beforeNameChange,
		notifySubscriptionChanged,
		notifyIntegrationChanged,
		runCallback,
		checkUsernameAvailability,
		getValidRoomName,
		getSetting,
	]) {
		stub.reset();
	}

	findRoom.resolves({ ...room });
	setName.resolves({ modifiedCount: 1 });
	updateSubscriptionNameAndAlert.resolves({ modifiedCount: 1 });
	updateIntegrationRoomName.resolves({ modifiedCount: 1 });
	saveSystemMessage.resolves(undefined);
	beforeNameChange.resolves(undefined);
	notifySubscriptionChanged.resolves(undefined);
	notifyIntegrationChanged.resolves(undefined);
	runCallback.resolves(undefined);
	checkUsernameAvailability.resolves(true);
	getValidRoomName.resolves('new-name');
	getSetting.withArgs('Hide_System_Messages').returns([]);
});

describe('saveRoomName', () => {
	it('persists the rename message without creating an alert when the room hides rename messages', async () => {
		findRoom.resolves({ ...room, sysMes: ['r'] });

		await saveRoomName('room-id', 'New name', user);

		expect(updateSubscriptionNameAndAlert.calledOnceWith('room-id', 'new-name', 'New name', false)).to.equal(true);
		expect(saveSystemMessage.calledOnceWith('r', 'room-id', 'New name', user)).to.equal(true);
	});

	it('persists the rename message without creating an alert when the global setting hides rename messages', async () => {
		getSetting.withArgs('Hide_System_Messages').returns(['r']);
		findRoom.resolves({ ...room, sysMes: undefined });

		await saveRoomName('room-id', 'New name', user);

		expect(updateSubscriptionNameAndAlert.calledOnceWith('room-id', 'new-name', 'New name', false)).to.equal(true);
		expect(saveSystemMessage.calledOnceWith('r', 'room-id', 'New name', user)).to.equal(true);
	});

	it('uses an explicit empty room system-message list instead of the global setting', async () => {
		getSetting.withArgs('Hide_System_Messages').returns(['r']);
		findRoom.resolves({ ...room, sysMes: [] });

		await saveRoomName('room-id', 'New name', user);

		expect(updateSubscriptionNameAndAlert.calledOnceWith('room-id', 'new-name', 'New name', true)).to.equal(true);
		expect(saveSystemMessage.calledOnceWith('r', 'room-id', 'New name', user)).to.equal(true);
	});

	it('creates the rename message and alert when rename messages are enabled', async () => {
		await saveRoomName('room-id', 'New name', user);

		expect(updateSubscriptionNameAndAlert.calledOnceWith('room-id', 'new-name', 'New name', true)).to.equal(true);
		expect(saveSystemMessage.calledOnceWith('r', 'room-id', 'New name', user)).to.equal(true);
	});

	it('does not create a new rename alert or message when sendMessage is false', async () => {
		await saveRoomName('room-id', 'New name', user, false);

		expect(updateSubscriptionNameAndAlert.calledOnceWith('room-id', 'new-name', 'New name', false)).to.equal(true);
		expect(saveSystemMessage.called).to.equal(false);
	});
});
