import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError, ServiceClassInternal } from '@rocket.chat/core-services';
import type { IScheduledMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import type { ScheduledMessageService as Service } from './service';

const sandbox = sinon.createSandbox();
const settingValues: Record<string, unknown> = {};
const watch = sandbox.stub();
const broadcast = sandbox.stub();
const cron = { add: sandbox.stub(), addAtTimestamp: sandbox.stub(), remove: sandbox.stub() };
const model = {
	findNextDueDate: sandbox.stub(),
	countByUserId: sandbox.stub(),
	insertOne: sandbox.stub(),
	findOneByIdAndUserId: sandbox.stub(),
	updateEditableByIdAndUserId: sandbox.stub(),
	deleteEditableByIdAndUserId: sandbox.stub(),
	findStaleSending: sandbox.stub(),
	claimNextDue: sandbox.stub(),
	findAll: sandbox.stub(),
	removeById: sandbox.stub(),
};
const hasPermission = sandbox.stub();
const canSendMessage = sandbox.stub();
const findMessageById = sandbox.stub();
const findUpload = sandbox.stub();
const confirmTemporaryFile = sandbox.stub();
const deleteById = sandbox.stub();

let ScheduledMessageService: typeof Service;

const inOneHour = () => new Date(Date.now() + 60 * 60 * 1000);

const rejection = async (promise: Promise<unknown>) =>
	promise.then(
		() => expect.fail('expected a rejection'),
		(error: unknown) => error as Error,
	);

const settingWatcher = () => watch.args.find(([id]) => id === 'Message_Scheduling_Enabled')?.[1];

describe('ScheduledMessageService', () => {
	let service: Service;

	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { api: { broadcast }, ClientSafeError, ServiceClassInternal } });
		mock.module('@rocket.chat/cron', { exports: { cronJobs: cron } });
		mock.module('../../settings', { exports: { settings: { get: (key: string) => settingValues[key], watch } } });
		mock.module('../../lib/authorization/hasPermission', { exports: { hasPermissionAsync: hasPermission } });
		mock.module('../../lib/authorization/canSendMessage', { exports: { canSendMessageAsync: canSendMessage } });
		mock.module('./deliverScheduledMessage', { exports: { deliverScheduledMessage: sandbox.stub() } });
		mock.module('../../lib/media/file-upload', { exports: { FileUpload: { getStore: () => ({ deleteById }) } } });
		mockModel('ScheduledMessages', model);
		mockModel('Users', { findOneById: async (_id: string) => ({ _id, username: 'alice', name: 'Alice', type: 'user' }) });
		mockModel('Messages', { findOneById: findMessageById });
		mockModel('Uploads', { findOneByIdAndUserIdAndRoomId: findUpload, confirmTemporaryFile });
		({ ScheduledMessageService } = await import('./service'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		sandbox.reset();
		settingValues.Message_Scheduling_Enabled = true;
		settingValues.Message_MaxAllowedSize = 5000;
		settingValues.E2E_Enable = false;
		settingValues.E2E_Allow_Unencrypted_Messages = true;
		hasPermission.resolves(true);
		deleteById.resolves(undefined);
		canSendMessage.resolves({ _id: 'r1' });
		service = new ScheduledMessageService();
	});

	it('registers a recurring job that recovers due items when the timestamp job is lost', async () => {
		model.findStaleSending.returns([]);
		await service.started();
		const [name, , watchdog] = cron.add.firstCall.args;

		await watchdog();

		expect(name).to.equal('scheduled-messages-watchdog');
		expect(model.claimNextDue.called).to.be.true;
	});

	it('deletes every scheduled message and its held files when the feature is turned off', async () => {
		const files = [{ _id: 'f1', name: 'a.png' }];
		model.findAll.returns([
			{ _id: 's1', u: { _id: 'u1' }, files },
			{ _id: 's2', u: { _id: 'u2' } },
		]);

		await settingWatcher()(false);

		expect(model.removeById.args).to.deep.equal([['s1'], ['s2']]);
		expect(deleteById.args).to.deep.equal([['f1']]);
		expect(broadcast.args).to.deep.equal([
			['notify.scheduledMessage', 'u1'],
			['notify.scheduledMessage', 'u2'],
		]);
	});

	it('keeps the scheduled messages when the feature is turned on', async () => {
		model.findAll.returns([{ _id: 's1', u: { _id: 'u1' } }]);

		await settingWatcher()(true);

		expect(model.removeById.called).to.be.false;
	});

	describe('scheduleNext', () => {
		it('schedules the next job even when processing fails', async () => {
			model.findNextDueDate.resolves(inOneHour());
			await service.scheduleNext();
			const runJob = cron.addAtTimestamp.firstCall.args[2];
			cron.addAtTimestamp.resetHistory();
			model.findStaleSending.throws(new Error('primary stepped down'));

			expect((await rejection(runJob())).message).to.equal('primary stepped down');

			sinon.assert.calledWithMatch(cron.addAtTimestamp, 'scheduled-messages', sinon.match.date, sinon.match.func);
		});

		it('replaces the job with one at the next due time', async () => {
			const next = inOneHour();
			model.findNextDueDate.resolves(next);

			await service.scheduleNext();

			sinon.assert.calledWith(cron.remove, 'scheduled-messages');
			sinon.assert.calledWith(cron.addAtTimestamp, 'scheduled-messages', next, sinon.match.func);
		});

		it('replaces the job one call at a time, so concurrent changes leave a single job', async () => {
			const calls: string[] = [];
			cron.remove.callsFake(async () => {
				calls.push('remove');
				await new Promise((resolve) => setImmediate(resolve));
			});
			cron.addAtTimestamp.callsFake(async () => {
				calls.push('add');
			});
			model.findNextDueDate.resolves(inOneHour());

			await Promise.all([service.scheduleNext(), service.scheduleNext()]);

			expect(calls).to.deep.equal(['remove', 'add', 'remove', 'add']);
		});

		it('leaves no job when nothing is pending', async () => {
			model.findNextDueDate.resolves(undefined);

			await service.scheduleNext();

			sinon.assert.calledWith(cron.remove, 'scheduled-messages');
			expect(cron.addAtTimestamp.called).to.be.false;
		});

		it('leaves no job when the setting is off', async () => {
			settingValues.Message_Scheduling_Enabled = false;
			model.findNextDueDate.resolves(inOneHour());

			await service.scheduleNext();

			expect(cron.addAtTimestamp.called).to.be.false;
		});
	});

	describe('create', () => {
		it('refuses a message with no text and no files', async () => {
			model.countByUserId.resolves(0);

			expect((await rejection(service.create('u1', { rid: 'r1', msg: '', scheduledAt: inOneHour() }))).message).to.include(
				'error-invalid-message',
			);
			expect(model.insertOne.called).to.be.false;
		});

		it('refuses a new item when the user is at the limit', async () => {
			model.countByUserId.resolves(100);

			expect((await rejection(service.create('u1', { rid: 'r1', msg: 'hi', scheduledAt: inOneHour() }))).message).to.include(
				'error-scheduled-messages-limit-reached',
			);
			expect(model.insertOne.called).to.be.false;
		});

		it('refuses plain text in an encrypted room that requires encryption', async () => {
			settingValues.E2E_Enable = true;
			settingValues.E2E_Allow_Unencrypted_Messages = false;
			canSendMessage.resolves({ _id: 'r1', encrypted: true });
			model.countByUserId.resolves(0);

			expect((await rejection(service.create('u1', { rid: 'r1', msg: 'hi', scheduledAt: inOneHour() }))).message).to.include(
				'error-not-allowed',
			);
			expect(model.insertOne.called).to.be.false;
		});

		it('schedules encrypted text in a room that requires encryption, and stores only the ciphertext', async () => {
			settingValues.E2E_Enable = true;
			settingValues.E2E_Allow_Unencrypted_Messages = false;
			canSendMessage.resolves({ _id: 'r1', encrypted: true });
			model.countByUserId.resolves(0);
			model.insertOne.resolves({ insertedId: 's1' });
			const content = { algorithm: 'rc.v2.aes-sha2', kid: 'k1', iv: 'iv', ciphertext: 'secret' } as const;

			await service.create('u1', { rid: 'r1', msg: '', t: 'e2e', content, scheduledAt: inOneHour() });

			sinon.assert.calledWithMatch(model.insertOne, { msg: '', t: 'e2e', content });
		});

		it('refuses a file that is not the author upload in this room', async () => {
			model.countByUserId.resolves(0);
			findUpload.resolves(null);

			const error = await rejection(
				service.create('u1', { rid: 'r1', msg: '', files: [{ _id: 'f1', name: 'a.png' }], scheduledAt: inOneHour() }),
			);

			expect(error.message).to.include('error-scheduled-message-file-missing');
			expect(model.insertOne.called).to.be.false;
		});

		it('refuses an upload that is not temporary, so a posted file cannot be held and deleted with the item', async () => {
			model.countByUserId.resolves(0);
			findUpload.resolves({ _id: 'f1', type: 'image/png' });

			const error = await rejection(
				service.create('u1', { rid: 'r1', msg: '', files: [{ _id: 'f1', name: 'a.png' }], scheduledAt: inOneHour() }),
			);

			expect(error.message).to.include('error-scheduled-message-file-missing');
			expect(model.insertOne.called).to.be.false;
			expect(confirmTemporaryFile.called).to.be.false;
		});

		it('refuses a file description longer than the message size limit', async () => {
			model.countByUserId.resolves(0);
			const description = 'x'.repeat(5001);

			const error = await rejection(
				service.create('u1', { rid: 'r1', msg: '', files: [{ _id: 'f1', name: 'a.png', description }], scheduledAt: inOneHour() }),
			);

			expect(error.message).to.include('error-message-size-exceeded');
			expect(model.insertOne.called).to.be.false;
		});

		it('refuses a thread reply whose parent message is in another room', async () => {
			model.countByUserId.resolves(0);
			findMessageById.resolves({ _id: 'parent', rid: 'other-room' });

			const error = await rejection(service.create('u1', { rid: 'r1', tmid: 'parent', msg: 'hi', scheduledAt: inOneHour() }));

			expect(error.message).to.include('error-invalid-message');
			expect(model.insertOne.called).to.be.false;
		});
	});

	describe('update and delete', () => {
		const item = { _id: 's1', rid: 'r1', u: { _id: 'u1' }, status: 'sending' } as IScheduledMessage;

		it('does not change an item that is being sent, and does not hold the files added to it', async () => {
			model.findOneByIdAndUserId.resolves(item);
			model.updateEditableByIdAndUserId.resolves(null);
			findUpload.resolves({ _id: 'f9', expiresAt: inOneHour() });

			const error = await rejection(service.update('u1', 's1', { msg: 'changed', files: [{ _id: 'f9', name: 'late.png' }] }));

			expect(error.message).to.include('error-scheduled-message-not-found');
			expect(confirmTemporaryFile.called).to.be.false;
		});

		it('keeps the held files when only the text changes', async () => {
			model.findOneByIdAndUserId.resolves({ ...item, status: 'pending', msg: 'hi', files: [{ _id: 'f1', name: 'a.png' }] });
			model.updateEditableByIdAndUserId.callsFake(async (_id, _uid, set) => ({ ...item, ...set }));

			await service.update('u1', 's1', { msg: 'changed' });

			expect(deleteById.called).to.be.false;
		});

		it('puts a failed message back in the queue only when it gets a new time, so a text edit does not send it at once', async () => {
			const scheduledAt = inOneHour();
			model.findOneByIdAndUserId.resolves({ ...item, status: 'failed', msg: 'hi', scheduledAt: new Date(0) });
			model.updateEditableByIdAndUserId.callsFake(async (_id, _uid, set) => ({ ...item, ...set }));

			await service.update('u1', 's1', { msg: 'fixed' });
			await service.update('u1', 's1', { scheduledAt });

			expect(model.updateEditableByIdAndUserId.args).to.deep.equal([
				['s1', 'u1', { msg: 'fixed' }],
				['s1', 'u1', { scheduledAt, status: 'pending' }],
			]);
		});

		it('refuses plain text in an edit of an encrypted message', async () => {
			model.findOneByIdAndUserId.resolves({
				...item,
				status: 'pending',
				msg: '',
				t: 'e2e',
				content: { algorithm: 'rc.v2.aes-sha2' },
			});

			expect((await rejection(service.update('u1', 's1', { msg: 'in the clear' }))).message).to.include('error-invalid-message');
			expect(model.updateEditableByIdAndUserId.called).to.be.false;
		});

		it('refuses an edit that gives a held file a description longer than the message size limit', async () => {
			model.findOneByIdAndUserId.resolves({ ...item, status: 'pending', msg: '', files: [{ _id: 'f1', name: 'a.png' }] });

			const error = await rejection(service.update('u1', 's1', { files: [{ _id: 'f1', name: 'a.png', description: 'x'.repeat(5001) }] }));

			expect(error.message).to.include('error-message-size-exceeded');
			expect(model.updateEditableByIdAndUserId.called).to.be.false;
		});

		it('refuses an edit that leaves no text and no files', async () => {
			model.findOneByIdAndUserId.resolves({ ...item, status: 'pending', msg: '', files: [{ _id: 'f1', name: 'a.png' }] });

			expect((await rejection(service.update('u1', 's1', { files: [] }))).message).to.include('error-invalid-message');
			expect(deleteById.called).to.be.false;
		});

		it('deletes the other held files when one is already gone', async () => {
			deleteById.callsFake(async (_id: string) => {
				if (_id === 'gone') {
					throw new Error('File not found for id gone');
				}
			});
			model.deleteEditableByIdAndUserId.resolves({
				...item,
				files: [
					{ _id: 'gone', name: 'a.png' },
					{ _id: 'f2', name: 'b.png' },
				],
			});

			await service.delete('u1', 's1');

			sinon.assert.calledWith(deleteById, 'f2');
		});

		it('does not delete an item that is being sent', async () => {
			model.deleteEditableByIdAndUserId.resolves(null);

			expect((await rejection(service.delete('u1', 's1'))).message).to.include('error-scheduled-message-not-found');
		});
	});
});
