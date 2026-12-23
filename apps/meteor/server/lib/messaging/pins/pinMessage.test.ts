import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeMessage, createFakeRoom, createFakeUser } from '../../../../tests/mocks/data';

const beforeSave = sinon.stub();

let unpinMessage: typeof import('./pinMessage').unpinMessage;

describe('unpinMessage', () => {
	const xmppFederation = { version: 1, role: 'host-muc', muc: 'general@conference.rc.example', origin: 'rc.example' } as const;
	const room = createFakeRoom({ xmppFederation });
	const user = createFakeUser();
	const message = createFakeMessage({ rid: room._id }) as IMessage;
	const setPinnedByIdAndUserId = sinon.stub();
	const cloneAndSaveAsHistoryById = sinon.stub();

	before(async () => {
		mock.module('@rocket.chat/apps', { exports: { AppEvents: {}, Apps: {} } });
		mock.module('@rocket.chat/core-services', { exports: { ClientSafeError, Message: { beforeSave } } });
		mock.module('../../../settings', {
			exports: { settings: { get: (key: string) => ['Message_AllowPinning', 'Message_KeepHistory'].includes(key) } },
		});
		mock.module('../../authorization', { exports: { canAccessRoomAsync: async () => true, roomAccessAttributes: { t: 1 } } });
		mock.module('../../authorization/hasPermission', { exports: { hasPermissionAsync: async () => true } });
		mock.module('../../messages/isTheLastMessage', { exports: { isTheLastMessage: () => false } });
		mock.module('../../notifyListener', { exports: { notifyOnRoomChangedById: sinon.stub(), notifyOnMessageChange: sinon.stub() } });
		mock.module('../../utils/getUserAvatarURL', { exports: { getUserAvatarURL: sinon.stub() } });
		mockModel('Messages', { findOneById: async () => ({ ...message }), setPinnedByIdAndUserId, cloneAndSaveAsHistoryById });
		mockModel('Subscriptions', { findOneByRoomIdAndUserId: async () => ({ _id: 'subscription' }) });
		mockModel('Users', { findOneById: async () => user });
		mockModel('Rooms', {
			findOneById: async (_id: string, { projection }: { projection: Record<string, 1> }) =>
				Object.fromEntries(Object.entries(room).filter(([key]) => key === '_id' || key in projection)),
		});
		({ unpinMessage } = await import('./pinMessage'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => sinon.resetHistory());

	it('tells the message service that the room is federated over XMPP, and unpins nothing it refuses (configuration-and-lifecycle R16)', async () => {
		beforeSave.rejects(new Error('refused'));

		await expect(unpinMessage(user._id, message)).to.be.rejectedWith('refused');

		expect(beforeSave.firstCall.args[0].room).to.deep.include({ xmppFederation });
		expect(setPinnedByIdAndUserId.called).to.equal(false);
		expect(cloneAndSaveAsHistoryById.called).to.equal(false);
	});

	it('keeps the pinned message in the history before it unpins it', async () => {
		beforeSave.callsFake(async ({ message }) => message);

		await unpinMessage(user._id, message);

		sinon.assert.callOrder(cloneAndSaveAsHistoryById, setPinnedByIdAndUserId);
	});
});
