import { after, before, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeMessage, createFakeRoom, createFakeUser } from '../../../tests/mocks/data';

const beforeDelete = sinon.stub();

let deleteMessage: typeof import('./deleteMessage').deleteMessage;

describe('deleteMessage', () => {
	const xmppFederation = { version: 1, role: 'host-muc', muc: 'general@conference.rc.example', origin: 'rc.example' } as const;
	const room = createFakeRoom({ xmppFederation });
	const message = createFakeMessage({ rid: room._id }) as IMessage;
	const removeById = sinon.stub();

	before(async () => {
		mock.module('@rocket.chat/apps', { exports: { AppEvents: {}, Apps: {} } });
		mock.module('@rocket.chat/core-services', { exports: { api: {}, ClientSafeError, Message: { beforeDelete } } });
		mock.module('../../settings', { exports: { settings: { get: () => false } } });
		mock.module('../authorization/canDeleteMessage', { exports: { canDeleteMessageAsync: sinon.stub() } });
		mock.module('../callbacks', { exports: { callbacks: {} } });
		mock.module('../media/file-upload', { exports: { FileUpload: {} } });
		mock.module('../notifyListener', {
			exports: {
				notifyOnRoomChangedById: sinon.stub(),
				notifyOnMessageChange: sinon.stub(),
				notifyOnSubscriptionChangedByRoomIdAndUserIds: sinon.stub(),
			},
		});
		mockModel('Messages', { findOneById: async () => message, removeById });
		mockModel('Rooms', {
			findOneById: async (_id: string, { projection }: { projection: Record<string, 1> }) =>
				Object.fromEntries(Object.entries(room).filter(([key]) => key === '_id' || key in projection)),
		});
		({ deleteMessage } = await import('./deleteMessage'));
	});

	after(() => mock.restoreAll());

	it('tells the message service that the room is federated over XMPP, and deletes nothing it refuses (configuration-and-lifecycle R16)', async () => {
		beforeDelete.rejects(new Error('refused'));

		await expect(deleteMessage(message, createFakeUser())).to.be.rejectedWith('refused');

		expect(beforeDelete.firstCall.args[1]).to.deep.include({ xmppFederation });
		expect(removeById.called).to.equal(false);
	});
});
