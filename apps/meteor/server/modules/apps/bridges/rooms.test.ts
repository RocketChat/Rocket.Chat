import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IRoom } from '@rocket.chat/apps-engine/definition/rooms';
import { RoomType } from '@rocket.chat/apps-engine/definition/rooms';
import { suppliesAbacAttributes } from '@rocket.chat/apps/dist/server/bridges/RoomBridge';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const createPrivateGroupMethod = sinon.stub();
const createChannelMethod = sinon.stub();
const createDirectMessage = sinon.stub();
const getSetting = sinon.stub();
const beforeNameChange = sinon.stub();
const callbacksRun = sinon.stub();
const notifyOnRoomChangedById = sinon.stub();
const notifyOnSubscriptionChangedByRoomId = sinon.stub();
const notifyOnIntegrationChangedByChannels = sinon.stub();
const addUserToRoom = sinon.stub();
const findRoomById = sinon.stub();
const updateOneRoom = sinon.stub();
const updateNameAndAlertByRoomId = sinon.stub();
const updateDisplayNameByRoomId = sinon.stub();
const updateFnameByRoomId = sinon.stub();
const updateIntegrationRoomName = sinon.stub();
const findUserById = sinon.stub();
const findUserByUsername = sinon.stub();

let AppRoomBridge: any;

const orchestrator = {
	debugLog: () => undefined,
	getConverters: () => ({
		get: () => ({ convertAppRoom: async (room: IRoom) => ({ name: room.slugifiedName }) }),
	}),
	getManager: () => ({ getOneById: (appId: string) => (appId === 'app-id' ? { getName: () => 'Classifier' } : undefined) }),
};

const abacAttributes = [{ key: 'clearance', values: ['secret'] }];

const buildRoom = (type: RoomType, attributes?: IRoom['abacAttributes']): IRoom =>
	({
		type,
		slugifiedName: 'classified',
		creator: { id: 'creator-id' },
		...(attributes && { abacAttributes: attributes }),
	}) as IRoom;

describe('AppRoomBridge.create', () => {
	before(async () => {
		mock.module('@rocket.chat/apps/dist/server/bridges/RoomBridge', { exports: { RoomBridge: class {}, suppliesAbacAttributes } });
		mock.module('@rocket.chat/core-services', { exports: { Room: { beforeNameChange } } });
		mock.module('../../../lib/callbacks', { exports: { callbacks: { run: callbacksRun } } });
		mock.module('../../../lib/notifyListener', {
			exports: {
				notifyOnRoomChangedById,
				notifyOnSubscriptionChangedByRoomId,
				notifyOnIntegrationChangedByChannels,
			},
		});
		mock.module('../../../lib/rooms/addUserToRoom', { exports: { addUserToRoom } });
		mock.module('../../../lib/rooms/deleteRoom', { exports: {} });
		mock.module('../../../lib/rooms/removeUserFromRoom', { exports: {} });
		mock.module('../../../meteor-methods/messages/createDirectMessage', { exports: { createDirectMessage } });
		mock.module('../../../meteor-methods/messages/createDiscussion', { exports: {} });
		mock.module('../../../meteor-methods/rooms/createChannel', { exports: { createChannelMethod } });
		mock.module('../../../meteor-methods/rooms/createPrivateGroup', { exports: { createPrivateGroupMethod } });
		mock.module('../../../settings', { exports: { settings: { get: getSetting } } });
		({ AppRoomBridge } = await import('./rooms'));
	});

	after(() => mock.restoreAll());

	let bridge: any;

	before(() => {
		mockModel('Users', { findOneById: findUserById, findOneByUsername: findUserByUsername });
		mockModel('Rooms', { findOneById: findRoomById, updateOne: updateOneRoom });
		mockModel('Subscriptions', { updateNameAndAlertByRoomId, updateDisplayNameByRoomId, updateFnameByRoomId });
		mockModel('Integrations', { updateRoomName: updateIntegrationRoomName });
	});

	beforeEach(() => {
		for (const stub of [createPrivateGroupMethod, createChannelMethod, createDirectMessage]) {
			stub.reset();
			stub.resolves({ rid: 'room-id' });
		}
		findUserById.reset();
		findUserById.callsFake(async (_id: string) => ({ _id, username: 'creator' }));
		findUserByUsername.reset();
		findRoomById.reset();
		updateOneRoom.reset();
		updateNameAndAlertByRoomId.reset();
		updateDisplayNameByRoomId.reset();
		updateFnameByRoomId.reset();
		updateIntegrationRoomName.reset();
		beforeNameChange.reset();
		callbacksRun.reset();
		notifyOnRoomChangedById.reset();
		notifyOnSubscriptionChangedByRoomId.reset();
		notifyOnIntegrationChangedByChannels.reset();
		addUserToRoom.reset();
		getSetting.reset();
		getSetting.withArgs('ABAC_Enabled').returns(true);
		bridge = new AppRoomBridge(orchestrator);
	});

	it('passes the ABAC attributes of a private room to the creation guard', async () => {
		expect(await bridge.create(buildRoom(RoomType.PRIVATE_GROUP, abacAttributes), [], 'app-id')).to.equal('room-id');
		expect(createPrivateGroupMethod.firstCall.args[7]).to.deep.equal(abacAttributes);
	});

	it('names the app creating a private room', async () => {
		await bridge.create(buildRoom(RoomType.PRIVATE_GROUP, abacAttributes), [], 'app-id');

		expect(createPrivateGroupMethod.firstCall.args[8]).to.deep.equal({ creator: 'creator-id', app: { _id: 'app-id', name: 'Classifier' } });
	});

	it('names the app by id when its name is unknown', async () => {
		await bridge.create(buildRoom(RoomType.PRIVATE_GROUP, abacAttributes), [], 'unknown-app-id');

		expect(createPrivateGroupMethod.firstCall.args[8]).to.deep.equal({
			creator: 'creator-id',
			app: { _id: 'unknown-app-id', name: undefined },
		});
	});

	it('passes no ABAC attributes when the app supplies an empty list', async () => {
		await bridge.create(buildRoom(RoomType.PRIVATE_GROUP, []), [], 'app-id');

		expect(createPrivateGroupMethod.firstCall.args[7]).to.be.undefined;
	});

	[
		{ shape: 'a string', abacAttributes: 'clearance' },
		{ shape: 'an object', abacAttributes: {} },
		{ shape: 'a list holding null', abacAttributes: [null] },
		{ shape: 'an attribute without values', abacAttributes: [{ key: 'clearance' }] },
		{ shape: 'an attribute whose values are a string', abacAttributes: [{ key: 'clearance', values: 'secret' }] },
		{ shape: 'an attribute whose key is a list', abacAttributes: [{ key: ['clearance'], values: ['secret'] }] },
		{
			shape: 'a list repeating a key',
			abacAttributes: [
				{ key: 'clearance', values: ['secret'] },
				{ key: 'clearance', values: ['topsecret'] },
			],
		},
	].forEach(({ shape, abacAttributes: malformed }) => {
		it(`refuses ABAC attributes given as ${shape}`, async () => {
			await expect(bridge.create({ ...buildRoom(RoomType.PRIVATE_GROUP), abacAttributes: malformed }, [], 'app-id')).to.be.rejectedWith(
				'error-abac-invalid-attributes',
			);
			expect(createPrivateGroupMethod.called).to.be.false;
		});
	});

	it('refuses ABAC attributes when ABAC is disabled', async () => {
		getSetting.withArgs('ABAC_Enabled').returns(false);

		await expect(bridge.create(buildRoom(RoomType.PRIVATE_GROUP, abacAttributes), [], 'app-id')).to.be.rejectedWith(
			'error-abac-not-enabled',
		);
		expect(createPrivateGroupMethod.called).to.be.false;
	});

	it('creates a private room without ABAC attributes when ABAC is disabled', async () => {
		getSetting.withArgs('ABAC_Enabled').returns(false);

		expect(await bridge.create(buildRoom(RoomType.PRIVATE_GROUP), [], 'app-id')).to.equal('room-id');
	});

	[RoomType.CHANNEL, RoomType.DIRECT_MESSAGE].forEach((type) => {
		it(`refuses ABAC attributes on a room of type ${type}`, async () => {
			await expect(bridge.create(buildRoom(type, abacAttributes), ['member'], 'app-id')).to.be.rejectedWith(
				'error-abac-attributes-private-rooms-only',
			);
			expect(createChannelMethod.called).to.be.false;
			expect(createDirectMessage.called).to.be.false;
		});
	});
});

describe('AppRoomBridge.update', () => {
	const makeBridge = (convertedRoom: Record<string, unknown>) =>
		new AppRoomBridge({
			debugLog: () => undefined,
			getConverters: () => ({
				get: () => ({ convertAppRoom: async () => convertedRoom }),
			}),
		});

	beforeEach(() => {
		findUserById.reset();
		findUserById.resolves({ _id: 'owner-id', username: 'owner' });
		findUserByUsername.reset();
		findRoomById.reset();
		updateOneRoom.reset();
		updateOneRoom.resolves({ matchedCount: 1 });
		updateNameAndAlertByRoomId.reset();
		updateNameAndAlertByRoomId.resolves({ modifiedCount: 1 });
		updateDisplayNameByRoomId.reset();
		updateDisplayNameByRoomId.resolves({ modifiedCount: 1 });
		updateFnameByRoomId.reset();
		updateFnameByRoomId.resolves({ modifiedCount: 1 });
		updateIntegrationRoomName.reset();
		updateIntegrationRoomName.resolves({ modifiedCount: 1 });
		beforeNameChange.reset();
		beforeNameChange.resolves(undefined);
		callbacksRun.reset();
		callbacksRun.resolves(undefined);
		notifyOnRoomChangedById.reset();
		notifyOnSubscriptionChangedByRoomId.reset();
		notifyOnIntegrationChangedByChannels.reset();
		addUserToRoom.reset();
	});

	it('throws when the room does not exist', async () => {
		findRoomById.resolves(null);
		const bridge = makeBridge({ name: 'new-name' });

		await expect(bridge.update({ id: 'missing-id' } as IRoom, [], 'app-id')).to.be.rejectedWith('Room id not found');
		expect(updateOneRoom.called).to.be.false;
		expect(notifyOnRoomChangedById.called).to.be.false;
	});

	it('updates subscriptions, integrations, notifications, and runs callbacks when renaming a channel', async () => {
		const previousRoom = { _id: 'room-id', t: 'c', name: 'old-name', fname: 'Old Name', u: { _id: 'owner-id' } };
		findRoomById.resolves(previousRoom);
		const bridge = makeBridge({ name: 'new-name', fname: 'New Name' });

		await bridge.update({ id: 'room-id' } as IRoom, [], 'app-id');

		expect(beforeNameChange.calledOnceWithExactly(previousRoom)).to.be.true;
		expect(updateOneRoom.calledOnceWithExactly({ _id: 'room-id' }, { $set: { name: 'new-name', fname: 'New Name' } })).to.be.true;
		expect(updateNameAndAlertByRoomId.calledOnceWithExactly('room-id', 'new-name', 'New Name')).to.be.true;
		expect(notifyOnSubscriptionChangedByRoomId.calledOnceWithExactly('room-id')).to.be.true;
		expect(updateIntegrationRoomName.calledOnceWithExactly('old-name', 'new-name')).to.be.true;
		expect(notifyOnIntegrationChangedByChannels.calledOnceWithExactly(['#new-name'])).to.be.true;
		expect(
			callbacksRun.calledOnceWithExactly('afterRoomNameChange', {
				room: previousRoom,
				name: 'New Name',
				oldName: 'old-name',
				user: { _id: 'owner-id', username: 'owner' },
			}),
		).to.be.true;
		expect(notifyOnRoomChangedById.calledOnceWithExactly('room-id')).to.be.true;
	});

	it('updates only fname on subscriptions and skips integrations when renaming a discussion', async () => {
		const previousRoom = { _id: 'disc-id', t: 'p', prid: 'parent-id', name: 'disc-slug', fname: 'Old Topic', u: { _id: 'owner-id' } };
		findRoomById.resolves(previousRoom);
		const bridge = makeBridge({ fname: 'New Topic' });

		await bridge.update({ id: 'disc-id' } as IRoom, [], 'app-id');

		expect(updateFnameByRoomId.calledOnceWithExactly('disc-id', 'New Topic')).to.be.true;
		expect(updateNameAndAlertByRoomId.called).to.be.false;
		expect(updateIntegrationRoomName.called).to.be.false;
		expect(notifyOnSubscriptionChangedByRoomId.calledOnceWithExactly('disc-id')).to.be.true;
		expect(callbacksRun.calledOnce).to.be.true;
		expect(notifyOnRoomChangedById.calledOnceWithExactly('disc-id')).to.be.true;
	});

	it('updates subscription name and fname when changing a discussion slugifiedName', async () => {
		const previousRoom = { _id: 'disc-id', t: 'p', prid: 'parent-id', name: 'disc-slug', fname: 'Old Topic', u: { _id: 'owner-id' } };
		findRoomById.resolves(previousRoom);
		const bridge = makeBridge({ name: 'new-disc-slug', fname: 'New Topic' });

		await bridge.update({ id: 'disc-id' } as IRoom, [], 'app-id');

		expect(updateNameAndAlertByRoomId.calledOnceWithExactly('disc-id', 'new-disc-slug', 'New Topic')).to.be.true;
		expect(updateFnameByRoomId.called).to.be.false;
		expect(updateIntegrationRoomName.called).to.be.false;
		expect(notifyOnSubscriptionChangedByRoomId.calledOnceWithExactly('disc-id')).to.be.true;
		expect(callbacksRun.calledOnce).to.be.true;
		expect(notifyOnRoomChangedById.calledOnceWithExactly('disc-id')).to.be.true;
	});

	it('skips integration rename when only the display name changes', async () => {
		const previousRoom = { _id: 'room-id', t: 'c', name: 'same-slug', fname: 'Old Display', u: { _id: 'owner-id' } };
		findRoomById.resolves(previousRoom);
		const bridge = makeBridge({ name: 'same-slug', fname: 'New Display' });

		await bridge.update({ id: 'room-id' } as IRoom, [], 'app-id');

		expect(updateNameAndAlertByRoomId.calledOnceWithExactly('room-id', 'same-slug', 'New Display')).to.be.true;
		expect(updateIntegrationRoomName.called).to.be.false;
		expect(callbacksRun.calledOnce).to.be.true;
		expect(notifyOnRoomChangedById.calledOnceWithExactly('room-id')).to.be.true;
	});

	it('notifies room changes without running rename hooks for non-name updates', async () => {
		findRoomById.resolves({ _id: 'room-id', t: 'c', name: 'general', fname: 'General', u: { _id: 'owner-id' } });
		const bridge = makeBridge({ ro: true });

		await bridge.update({ id: 'room-id' } as IRoom, [], 'app-id');

		expect(beforeNameChange.called).to.be.false;
		expect(updateNameAndAlertByRoomId.called).to.be.false;
		expect(updateDisplayNameByRoomId.called).to.be.false;
		expect(updateFnameByRoomId.called).to.be.false;
		expect(updateIntegrationRoomName.called).to.be.false;
		expect(callbacksRun.called).to.be.false;
		expect(notifyOnRoomChangedById.calledOnceWithExactly('room-id')).to.be.true;
	});

	it('does not trigger rename hooks for direct messages', async () => {
		findRoomById.resolves({ _id: 'dm-id', t: 'd', fname: 'Alice', u: { _id: 'owner-id' } });
		const bridge = makeBridge({ fname: 'Alice Updated' });

		await bridge.update({ id: 'dm-id' } as IRoom, [], 'app-id');

		expect(beforeNameChange.called).to.be.false;
		expect(updateNameAndAlertByRoomId.called).to.be.false;
		expect(updateDisplayNameByRoomId.called).to.be.false;
		expect(updateFnameByRoomId.called).to.be.false;
		expect(callbacksRun.called).to.be.false;
		expect(notifyOnRoomChangedById.calledOnceWithExactly('dm-id')).to.be.true;
	});

	it('adds provided members and skips callbacks if room creator cannot be found', async () => {
		findRoomById.resolves({ _id: 'room-id', t: 'c', name: 'old-name', fname: 'Old Name', u: { _id: 'missing-id' } });
		findUserById.resolves(null);
		findUserByUsername.withArgs('alice').resolves({ _id: 'alice-id', username: 'alice' });
		findUserByUsername.withArgs('ghost').resolves(null);
		const bridge = makeBridge({ name: 'new-name', fname: 'New Name' });

		await bridge.update({ id: 'room-id' } as IRoom, ['alice', 'ghost'], 'app-id');

		expect(callbacksRun.called).to.be.false;
		expect(updateNameAndAlertByRoomId.calledOnce).to.be.true;
		expect(notifyOnRoomChangedById.calledOnceWithExactly('room-id')).to.be.true;
		expect(addUserToRoom.calledOnceWithExactly('room-id', { _id: 'alice-id', username: 'alice' })).to.be.true;
	});

	it('updates subscription display name when renaming a livechat room without a name', async () => {
		const previousRoom = { _id: 'lc-id', t: 'l', fname: 'Old Visitor', u: { _id: 'owner-id' } };
		findRoomById.resolves(previousRoom);
		const bridge = makeBridge({ fname: 'New Visitor' });

		await bridge.update({ id: 'lc-id' } as IRoom, [], 'app-id');

		expect(updateDisplayNameByRoomId.calledOnceWithExactly('lc-id', 'New Visitor')).to.be.true;
		expect(updateNameAndAlertByRoomId.called).to.be.false;
		expect(updateFnameByRoomId.called).to.be.false;
		expect(notifyOnSubscriptionChangedByRoomId.calledOnceWithExactly('lc-id')).to.be.true;
		expect(updateIntegrationRoomName.called).to.be.false;
		expect(callbacksRun.calledOnce).to.be.true;
		expect(notifyOnRoomChangedById.calledOnceWithExactly('lc-id')).to.be.true;
	});

	it('still notifies and adds members on rename failure and reconciles on retry', async () => {
		const renameError = new Error('subscription write failed');
		findRoomById.resolves({ _id: 'room-id', t: 'c', name: 'old-name', fname: 'Old Name', u: { _id: 'owner-id' } });
		findUserByUsername.withArgs('alice').resolves({ _id: 'alice-id', username: 'alice' });
		updateNameAndAlertByRoomId.onFirstCall().rejects(renameError);
		updateNameAndAlertByRoomId.onSecondCall().resolves({ modifiedCount: 1 });
		const bridge = makeBridge({ name: 'new-name', fname: 'New Name' });

		await expect(bridge.update({ id: 'room-id' } as IRoom, ['alice'], 'app-id')).to.be.rejectedWith('subscription write failed');
		expect(notifyOnRoomChangedById.calledOnceWithExactly('room-id')).to.be.true;
		expect(addUserToRoom.calledOnceWithExactly('room-id', { _id: 'alice-id', username: 'alice' })).to.be.true;

		// Retry after room write has already committed with the new names.
		findRoomById.resolves({ _id: 'room-id', t: 'c', name: 'new-name', fname: 'New Name', u: { _id: 'owner-id' } });
		await bridge.update({ id: 'room-id' } as IRoom, [], 'app-id');

		expect(updateNameAndAlertByRoomId.calledTwice).to.be.true;
		expect(updateIntegrationRoomName.calledOnceWithExactly('old-name', 'new-name')).to.be.true;
		expect(notifyOnIntegrationChangedByChannels.calledOnceWithExactly(['#new-name'])).to.be.true;
		expect(callbacksRun.calledOnce).to.be.true;

		// Subsequent update with unchanged names no longer re-runs rename side effects.
		await bridge.update({ id: 'room-id' } as IRoom, [], 'app-id');
		expect(updateNameAndAlertByRoomId.calledTwice).to.be.true;
		expect(callbacksRun.calledOnce).to.be.true;
	});

	it('resolves omitted target fields from the current room after a failed rename', async () => {
		const convertAppRoom = sinon.stub();
		convertAppRoom.onFirstCall().resolves({ name: 'B', fname: 'Room B' });
		convertAppRoom.onSecondCall().resolves({ fname: 'Room B2' });
		const bridge = new AppRoomBridge({
			debugLog: () => undefined,
			getConverters: () => ({ get: () => ({ convertAppRoom }) }),
		});

		findRoomById.resolves({ _id: 'room-id', t: 'c', name: 'A', fname: 'Old A', u: { _id: 'owner-id' } });
		updateNameAndAlertByRoomId.onFirstCall().rejects(new Error('subscription write failed'));
		updateNameAndAlertByRoomId.onSecondCall().resolves({ modifiedCount: 1 });
		updateIntegrationRoomName.onFirstCall().rejects(new Error('integration write failed'));
		updateIntegrationRoomName.onSecondCall().resolves({ modifiedCount: 1 });

		await expect(bridge.update({ id: 'room-id' } as IRoom, [], 'app-id')).to.be.rejectedWith('subscription write failed');

		// Later display-name-only update on the same bridge omits name; must keep current room name 'B' and retry integrations A -> B.
		findRoomById.resolves({ _id: 'room-id', t: 'c', name: 'B', fname: 'Room B', u: { _id: 'owner-id' } });
		await bridge.update({ id: 'room-id' } as IRoom, [], 'app-id');

		expect(updateNameAndAlertByRoomId.secondCall.args).to.deep.equal(['room-id', 'B', 'Room B2']);
		expect(updateIntegrationRoomName.calledTwice).to.be.true;
		expect(updateIntegrationRoomName.secondCall.args).to.deep.equal(['A', 'B']);
		expect(notifyOnIntegrationChangedByChannels.calledOnceWithExactly(['#B'])).to.be.true;
	});

	it('preserves the original callback snapshot while advancing integration renames across consecutive renames', async () => {
		const convertAppRoom = sinon.stub();
		convertAppRoom.onFirstCall().resolves({ name: 'B', fname: 'B' });
		convertAppRoom.onSecondCall().resolves({ name: 'C', fname: 'C' });
		const bridge = new AppRoomBridge({
			debugLog: () => undefined,
			getConverters: () => ({ get: () => ({ convertAppRoom }) }),
		});

		const roomA = { _id: 'room-id', t: 'c', name: 'A', fname: 'A', u: { _id: 'owner-id' } };
		const roomB = { _id: 'room-id', t: 'c', name: 'B', fname: 'B', u: { _id: 'owner-id' } };
		findRoomById.resolves(roomA);
		callbacksRun.onFirstCall().rejects(new Error('callback failed'));
		callbacksRun.onSecondCall().resolves(undefined);

		await expect(bridge.update({ id: 'room-id' } as IRoom, [], 'app-id')).to.be.rejectedWith('callback failed');

		findRoomById.resolves(roomB);
		await bridge.update({ id: 'room-id' } as IRoom, [], 'app-id');

		expect(updateIntegrationRoomName.firstCall.args).to.deep.equal(['A', 'B']);
		expect(updateIntegrationRoomName.secondCall.args).to.deep.equal(['B', 'C']);
		expect(callbacksRun.secondCall.args).to.deep.equal([
			'afterRoomNameChange',
			{
				room: roomA,
				name: 'C',
				oldName: 'A',
				user: { _id: 'owner-id', username: 'owner' },
			},
		]);
	});

	it('preserves the original rename error if member lookup fails', async () => {
		const renameError = new Error('subscription write failed');
		findRoomById.resolves({ _id: 'room-id', t: 'c', name: 'old-name', fname: 'Old Name', u: { _id: 'owner-id' } });
		updateNameAndAlertByRoomId.rejects(renameError);
		findUserByUsername.rejects(new Error('member lookup failed'));
		const bridge = makeBridge({ name: 'new-name', fname: 'New Name' });

		await expect(bridge.update({ id: 'room-id' } as IRoom, ['alice'], 'app-id')).to.be.rejectedWith('subscription write failed');
		expect(notifyOnRoomChangedById.calledOnceWithExactly('room-id')).to.be.true;
	});
});
