import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const settingsValues: Record<string, unknown> = {};
const canSendMessageAsync = sinon.stub();
const hasPermissionAsync = sinon.stub();
const updateMessage = sinon.stub();

const usersFindOneById = sinon.stub();
const messagesFindOneById = sinon.stub();

let executeUpdateMessage: typeof import('./updateMessage').executeUpdateMessage;

const user = { _id: 'user-id', username: 'john' };

describe('executeUpdateMessage', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { ClientSafeError } });
		mock.module('../../lib/authorization/canSendMessage', { exports: { canSendMessageAsync } });
		mock.module('../../lib/authorization/hasPermission', { exports: { hasPermissionAsync } });
		mock.module('../../lib/messages/updateMessage', { exports: { updateMessage } });
		mock.module('../../settings', { exports: { settings: { get: (key: string) => settingsValues[key] } } });
		({ executeUpdateMessage } = await import('./updateMessage'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Users', { findOneById: usersFindOneById });
		mockModel('Messages', { findOneById: messagesFindOneById });
	});

	beforeEach(() => {
		Object.assign(settingsValues, {
			Message_AllowEditing: true,
			Message_AllowEditing_BlockEditInMinutes: 0,
			Message_MaxAllowedSize: 10,
		});
		canSendMessageAsync.reset();
		canSendMessageAsync.resolves({ _id: 'room-id', t: 'c' });
		hasPermissionAsync.reset();
		hasPermissionAsync.resolves(false);
		updateMessage.reset();
		updateMessage.resolves(undefined);
		usersFindOneById.reset();
		usersFindOneById.resolves(user);
		messagesFindOneById.reset();
		messagesFindOneById.resolves({
			_id: 'msg-id',
			rid: 'room-id',
			msg: 'ok',
			ts: new Date(),
			u: { _id: 'user-id', username: 'john' },
		});
	});

	it('should accept an edited message as long as Message_MaxAllowedSize', async () => {
		await executeUpdateMessage('user-id', { _id: 'msg-id', rid: 'room-id', msg: '0123456789' });

		expect(updateMessage.calledOnce).to.equal(true);
	});

	it('should reject an edited message longer than Message_MaxAllowedSize', async () => {
		const error = await executeUpdateMessage('user-id', { _id: 'msg-id', rid: 'room-id', msg: '01234567890' }).catch((e: unknown) => e);

		expect(error).to.be.instanceOf(ClientSafeError);
		expect(error).to.include({
			error: 'error-message-size-exceeded',
			reason: 'Message size exceeds Message_MaxAllowedSize',
		});
		expect((error as ClientSafeError).details).to.deep.equal({ method: 'updateMessage' });
		expect(usersFindOneById.called).to.equal(false);
		expect(updateMessage.called).to.equal(false);
	});

	it('should treat a missing Message_MaxAllowedSize as zero', async () => {
		settingsValues.Message_MaxAllowedSize = undefined;

		await expect(executeUpdateMessage('user-id', { _id: 'msg-id', rid: 'room-id', msg: 'a' })).to.be.rejectedWith(
			ClientSafeError,
			'[error-message-size-exceeded]',
		);
		expect(updateMessage.called).to.equal(false);
	});

	it('should reject an oversized attachment description edit', async () => {
		messagesFindOneById.resolves({
			_id: 'msg-id',
			rid: 'room-id',
			msg: '',
			attachments: [{ description: 'short' }],
			ts: new Date(),
			u: { _id: 'user-id', username: 'john' },
		});

		await expect(executeUpdateMessage('user-id', { _id: 'msg-id', rid: 'room-id', msg: '01234567890' })).to.be.rejectedWith(
			ClientSafeError,
			'[error-message-size-exceeded]',
		);
		expect(updateMessage.called).to.equal(false);
	});

	it('should allow editing an encrypted message with content instead of msg', async () => {
		messagesFindOneById.resolves({
			_id: 'msg-id',
			rid: 'room-id',
			t: 'e2e',
			msg: '',
			content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'old' },
			ts: new Date(),
			u: { _id: 'user-id', username: 'john' },
		});

		await executeUpdateMessage('user-id', {
			_id: 'msg-id',
			rid: 'room-id',
			content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'new-ciphertext-longer-than-max' },
		});

		expect(updateMessage.calledOnce).to.equal(true);
	});

	it('should allow updating customFields when msg is unchanged even if it exceeds Message_MaxAllowedSize', async () => {
		messagesFindOneById.resolves({
			_id: 'msg-id',
			rid: 'room-id',
			msg: '01234567890',
			ts: new Date(),
			u: { _id: 'user-id', username: 'john' },
		});

		await executeUpdateMessage('user-id', {
			_id: 'msg-id',
			rid: 'room-id',
			msg: '01234567890',
			customFields: { foo: 'bar' },
		});

		expect(updateMessage.calledOnce).to.equal(true);
	});

	it('should reject unauthorized edits with error-action-not-allowed before checking message size', async () => {
		messagesFindOneById.resolves({
			_id: 'msg-id',
			rid: 'room-id',
			msg: 'ok',
			ts: new Date(),
			u: { _id: 'other-user-id', username: 'jane' },
		});

		await expect(executeUpdateMessage('user-id', { _id: 'msg-id', rid: 'room-id', msg: '01234567890' })).to.be.rejectedWith(
			ClientSafeError,
			'[error-action-not-allowed]',
		);
		expect(updateMessage.called).to.equal(false);
	});
});
