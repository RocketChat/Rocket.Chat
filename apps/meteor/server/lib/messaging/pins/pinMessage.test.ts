import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeMessage, createFakeRoom } from '../../../../tests/mocks/data';

const settingsGet = sinon.stub();
const hasPermissionAsync = sinon.stub();
const canAccessRoomAsync = sinon.stub();
const notifyOnMessageChange = sinon.stub();
const notifyOnRoomChangedById = sinon.stub();
const beforeSave = sinon.stub();
const saveSystemMessage = sinon.stub();

const Messages = { findOneById: sinon.stub(), setPinnedByIdAndUserId: sinon.stub() };
const Rooms = { findOneById: sinon.stub(), setLastMessagePinned: sinon.stub() };
const Users = { findOneById: sinon.stub() };

let pinMessage: typeof import('./pinMessage').pinMessage;

describe('pinMessage', () => {
	const pinner = { _id: 'pinner-id', username: 'pinner' };
	const author = { _id: 'author-id', username: 'author' };

	before(async () => {
		mock.module('@rocket.chat/apps', {
			exports: { Apps: { self: undefined }, AppEvents: { IPostMessagePinned: 'IPostMessagePinned' } },
		});
		mock.module('@rocket.chat/core-services', {
			exports: { ClientSafeError, Message: { beforeSave, saveSystemMessage } },
		});
		mock.module('../../../settings', { exports: { settings: { get: settingsGet } } });
		mock.module('../../authorization', { exports: { canAccessRoomAsync, roomAccessAttributes: {} } });
		mock.module('../../authorization/hasPermission', { exports: { hasPermissionAsync } });
		mock.module('../../notifyListener', { exports: { notifyOnMessageChange, notifyOnRoomChangedById } });
		mock.module('../../utils/getUserAvatarURL', { exports: { getUserAvatarURL: sinon.stub().returns('/avatar/author') } });

		({ pinMessage } = await import('./pinMessage'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Messages', Messages);
		mockModel('Rooms', Rooms);
		mockModel('Users', Users);
	});

	const setup = ({ isLastMessage }: { isLastMessage: boolean }) => {
		const message = createFakeMessage({ u: author, pinned: false });
		const room = createFakeRoom({
			_id: message.rid,
			lastMessage: isLastMessage ? message : createFakeMessage({ rid: message.rid }),
		});

		Messages.findOneById.resolves({ ...message });
		Rooms.findOneById.resolves(room);

		return { message, room };
	};

	beforeEach(() => {
		for (const stub of [
			settingsGet,
			hasPermissionAsync,
			canAccessRoomAsync,
			notifyOnMessageChange,
			notifyOnRoomChangedById,
			beforeSave,
			saveSystemMessage,
			...Object.values(Messages),
			...Object.values(Rooms),
			...Object.values(Users),
		]) {
			stub.reset();
		}

		settingsGet.withArgs('Message_AllowPinning').returns(true);
		settingsGet.withArgs('Store_Last_Message').returns(true);
		settingsGet.withArgs('Message_QuoteChainLimit').returns(2);
		hasPermissionAsync.resolves(true);
		canAccessRoomAsync.resolves(true);
		Users.findOneById.resolves(pinner);
		beforeSave.callsFake(async ({ message }: { message: IMessage }) => message);
		saveSystemMessage.resolves();
	});

	it('should notify clients that the pinned message changed', async () => {
		const { message } = setup({ isLastMessage: false });

		await pinMessage(message, pinner._id);

		expect(Messages.setPinnedByIdAndUserId.calledOnce).to.be.true;
		expect(notifyOnMessageChange.calledOnceWith({ id: message._id })).to.be.true;
	});

	it('should notify clients that the room changed when the pinned message is the last one in the room', async () => {
		const { message, room } = setup({ isLastMessage: true });

		await pinMessage(message, pinner._id);

		expect(Rooms.setLastMessagePinned.calledOnce).to.be.true;
		expect(notifyOnRoomChangedById.calledOnceWith(room._id)).to.be.true;
	});

	it('should not notify a room change when the pinned message is not the last one in the room', async () => {
		const { message } = setup({ isLastMessage: false });

		await pinMessage(message, pinner._id);

		expect(Rooms.setLastMessagePinned.called).to.be.false;
		expect(notifyOnRoomChangedById.called).to.be.false;
	});
});
