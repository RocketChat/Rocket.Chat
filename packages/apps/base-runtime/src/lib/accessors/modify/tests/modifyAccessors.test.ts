import * as assert from 'node:assert';
import { after, beforeEach, describe, it } from 'node:test';

import { AppObjectRegistry } from '../../../../AppObjectRegistry';
import { createHostClient } from '../../../host';
import { createRecordingSender } from '../../tests/helpers/parityHarness';
import { LivechatUpdater } from '../LivechatUpdater';
import { ModerationModify } from '../ModerationModify';
import { ModifyDeleter } from '../ModifyDeleter';
import { OAuthAppsModify } from '../OAuthAppsModify';
import { SchedulerModify } from '../SchedulerModify';
import { UIController } from '../UIController';
import { UploadCreator } from '../UploadCreator';
import { UserUpdater } from '../UserUpdater';

const setup = (responses = {}) => {
	const rec = createRecordingSender(responses);
	return { rec, sender: rec.sender };
};

describe('Modify accessors (base-runtime)', () => {
	beforeEach(() => {
		AppObjectRegistry.clear();
		AppObjectRegistry.set('id', 'deno-test');
	});

	after(() => {
		AppObjectRegistry.clear();
	});

	describe('ModifyDeleter', () => {
		it('deleteRoom/deleteMessage/removeUsersFromRoom send the room and message contract calls', async () => {
			const { rec, sender } = setup();
			const deleter = new ModifyDeleter(sender);
			const message = { id: 'm1' } as any;
			const user = { id: 'u1' } as any;
			await deleter.deleteRoom('r1');
			await deleter.deleteMessage(message, user);
			await deleter.removeUsersFromRoom('r1', ['a', 'b']);
			assert.deepStrictEqual(rec.emitted(), [
				{ method: 'room.delete', params: { room: 'r1' } },
				{ method: 'message.delete', params: { message, user } },
				{ method: 'room.removeUsers', params: { roomId: 'r1', usernames: ['a', 'b'] } },
			]);
		});

		it('removeUsersFromRoom rejects more than 50 usernames', async () => {
			const { sender } = setup();
			await assert.rejects(
				() =>
					new ModifyDeleter(sender).removeUsersFromRoom(
						'r1',
						Array.from({ length: 51 }, (_v, i) => `u${i}`),
					),
				/maximum of 50 members/,
			);
		});

		it('deleteUsers sends the app-supplied app id as targetAppId (not the sentinel)', async () => {
			const { rec, sender } = setup();
			await new ModifyDeleter(sender).deleteUsers('target-app', 'bot' as any);
			assert.deepStrictEqual(rec.emitted()[0], {
				method: 'user.deleteUsersCreatedByApp',
				params: { targetAppId: 'target-app', type: 'bot' },
			});
		});
	});

	describe('SchedulerModify', () => {
		it('namespaces the job id with the real app id', async () => {
			const { rec, sender } = setup();
			await new SchedulerModify(createHostClient(sender)).scheduleOnce({ id: 'job', when: 'x' } as any);
			assert.deepStrictEqual(rec.emitted()[0], {
				method: 'scheduler.scheduleOnce',
				params: { job: { id: 'job_deno-test', when: 'x' } },
			});
		});

		it('does not double-namespace an id that already carries the app id', async () => {
			const { rec, sender } = setup();
			await new SchedulerModify(createHostClient(sender)).cancelJob('job_deno-test');
			assert.deepStrictEqual(rec.emitted()[0], {
				method: 'scheduler.cancelJob',
				params: { jobId: 'job_deno-test' },
			});
		});
	});

	describe('ModerationModify', () => {
		it('sends the app id that the app passes as targetAppId', async () => {
			const { rec, sender } = setup();
			const moderation = new ModerationModify(createHostClient(sender));

			await moderation.report('m1', 'desc', 'u1', 'target-app');
			await moderation.dismissReportsByMessageId('m1', 'spam', 'delete', 'target-app');
			await moderation.dismissReportsByUserId('u1', 'spam', 'delete', 'target-app');

			assert.deepStrictEqual(rec.emitted(), [
				{ method: 'moderation.report', params: { messageId: 'm1', description: 'desc', userId: 'u1', targetAppId: 'target-app' } },
				{
					method: 'moderation.dismissReportsByMessageId',
					params: { messageId: 'm1', reason: 'spam', action: 'delete', targetAppId: 'target-app' },
				},
				{
					method: 'moderation.dismissReportsByUserId',
					params: { userId: 'u1', reason: 'spam', action: 'delete', targetAppId: 'target-app' },
				},
			]);
		});
	});

	describe('OAuthAppsModify', () => {
		it('sends each change with the OAuth app and its id', async () => {
			const { rec, sender } = setup();
			const modify = new OAuthAppsModify(createHostClient(sender));
			await modify.createOAuthApp({ name: 'x' } as any);
			await modify.updateOAuthApp({ name: 'y' } as any, 'o1');
			await modify.deleteOAuthApp('o1');
			assert.deepStrictEqual(rec.emitted(), [
				{ method: 'oauthApps.create', params: { oAuthApp: { name: 'x' } } },
				{ method: 'oauthApps.update', params: { oAuthApp: { name: 'y' }, id: 'o1' } },
				{ method: 'oauthApps.delete', params: { id: 'o1' } },
			]);
		});
	});

	describe('UserUpdater', () => {
		it('updateStatus wraps statusText+status into a partial user update', async () => {
			const { rec, sender } = setup();
			await new UserUpdater(createHostClient(sender)).updateStatus({ id: 'u1' } as any, 'brb', 'online' as any);
			assert.deepStrictEqual(rec.emitted()[0], {
				method: 'user.update',
				params: { user: { id: 'u1' }, updates: { statusText: 'brb', status: 'online' } },
			});
		});

		it('endActiveState sends the user id and the status id', async () => {
			const { rec, sender } = setup();
			await new UserUpdater(createHostClient(sender)).endActiveState('u1', 'status-1');
			assert.deepStrictEqual(rec.emitted()[0], {
				method: 'user.endActiveState',
				params: { userId: 'u1', statusId: 'status-1' },
			});
		});
	});

	describe('LivechatUpdater', () => {
		it('setCustomFields maps a >0 host result to boolean true', async () => {
			const { rec, sender } = setup({ 'livechat.setCustomFields': 1 });
			assert.strictEqual(await new LivechatUpdater(createHostClient(sender)).setCustomFields('tok', 'k', 'v', true), true);
			assert.deepStrictEqual(rec.emitted()[0], {
				method: 'livechat.setCustomFields',
				params: { data: { token: 'tok', key: 'k', value: 'v', overwrite: true } },
			});

			const zero = setup({ 'livechat.setCustomFields': 0 });
			assert.strictEqual(await new LivechatUpdater(createHostClient(zero.sender)).setCustomFields('tok', 'k', 'v', true), false);
		});
	});

	describe('UploadCreator', () => {
		it('does not fetch the app user when a visitorToken is provided', async () => {
			const { rec, sender } = setup();
			await new UploadCreator(createHostClient(sender)).uploadBuffer(Buffer.from([1]), {
				filename: 'f',
				room: { id: 'r1' },
				visitorToken: 'vtok',
			} as any);
			assert.deepStrictEqual(rec.methods(), ['upload.createUpload']);
		});

		it('sends no threadId in the details when the descriptor omits it', async () => {
			const { rec, sender } = setup();
			await new UploadCreator(createHostClient(sender)).uploadBuffer(Buffer.from([1]), {
				filename: 'f',
				room: { id: 'r1' },
				user: { id: 'u1' },
			} as any);
			const { details } = rec.emitted()[0].params as any;
			assert.strictEqual(Object.hasOwn(details, 'threadId'), false);
		});

		it('sends the threadId in the details to upload.createUpload', async () => {
			const { rec, sender } = setup();
			await new UploadCreator(createHostClient(sender)).uploadBuffer(Buffer.from([1]), {
				filename: 'f',
				room: { id: 'r1' },
				user: { id: 'u1' },
				threadId: 'tm1',
			} as any);
			const { details } = rec.emitted()[0].params as any;
			assert.strictEqual(details.threadId, 'tm1');
		});
	});

	describe('UIController', () => {
		it('openSurfaceView sends a modal through uiInteraction.notifyUser and stamps the real app id', async () => {
			const { rec, sender } = setup();
			const user = { id: 'u1' } as any;
			await new UIController(createHostClient(sender)).openSurfaceView(
				{ type: 'modal', title: { type: 'plain_text', text: 't' }, blocks: [{ type: 'section' }] } as any,
				{ triggerId: 'tr1' } as any,
				user,
			);

			const call = rec.emitted()[0];
			assert.strictEqual(call.method, 'uiInteraction.notifyUser');
			assert.deepStrictEqual(Object.keys(call.params as object), ['user', 'interaction']);
			assert.deepEqual((call.params as any).user, user);
			// The interaction payload carries the app id that the subprocess registered.
			assert.strictEqual((call.params as any).interaction.appId, 'deno-test');
		});
	});
});
