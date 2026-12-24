import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeMessage, createFakeRoom, createFakeUser } from '../../../tests/mocks/data';

const beforeSave = sinon.stub();

let updateMessage: typeof import('./updateMessage').updateMessage;

describe('updateMessage', () => {
	const room = createFakeRoom();
	const user = createFakeUser();
	const message = createFakeMessage({ rid: room._id }) as IMessage;
	const cloneAndSaveAsHistoryById = sinon.stub();
	const updateOne = sinon.stub();

	before(async () => {
		mock.module('@rocket.chat/apps', { exports: { AppEvents: {}, Apps: {} } });
		mock.module('@rocket.chat/core-services', { exports: { ClientSafeError, Message: { beforeSave } } });
		mock.module('../../hooks/messages/afterSaveMessage', { exports: { afterSaveMessage: sinon.stub() } });
		mock.module('../../settings', { exports: { settings: { get: (key: string) => key === 'Message_KeepHistory' } } });
		mock.module('../messaging/validateCustomMessageFields', { exports: { validateCustomMessageFields: sinon.stub() } });
		mock.module('../notifyListener', { exports: { notifyOnRoomChangedById: sinon.stub() } });
		mock.module('../uikit/reportInvalidBlocks', { exports: { reportInvalidBlocks: sinon.stub() } });
		mockModel('Messages', { findOneById: async () => null, cloneAndSaveAsHistoryById, updateOne });
		mockModel('Rooms', { findOneById: async () => room });
		({ updateMessage } = await import('./updateMessage'));
	});

	beforeEach(() => sinon.resetHistory());

	after(() => mock.restoreAll());

	it('saves nothing in the history when the message service refuses the edit (configuration-and-lifecycle R16)', async () => {
		beforeSave.rejects(new Error('refused'));

		await expect(updateMessage({ ...message, msg: 'edited' }, user, message)).to.be.rejectedWith('refused');

		expect(cloneAndSaveAsHistoryById.called).to.equal(false);
		expect(updateOne.called).to.equal(false);
	});

	it('keeps the original message in the history before it saves the edit', async () => {
		beforeSave.callsFake(async ({ message }) => message);

		await updateMessage({ ...message, msg: 'edited' }, user, message);

		sinon.assert.callOrder(cloneAndSaveAsHistoryById, updateOne);
	});
});
