import * as assert from 'node:assert';
import { describe, it } from 'node:test';

import { createHostClient } from '../../../host';
import { createRecordingSender } from '../../tests/helpers/parityHarness';
import { CallHistoryRead } from '../CallHistoryRead';
import { CloudWorkspaceRead } from '../CloudWorkspaceRead';
import { ContactRead } from '../ContactRead';
import { LivechatRead } from '../LivechatRead';
import { MessageRead } from '../MessageRead';
import { OAuthAppsReader } from '../OAuthAppsReader';
import { PersistenceRead } from '../PersistenceRead';
import { RoleRead } from '../RoleRead';
import { RoomRead } from '../RoomRead';
import { ThreadRead } from '../ThreadRead';
import { UploadRead } from '../UploadRead';
import { UserRead } from '../UserRead';
import { VideoConferenceRead } from '../VideoConferenceRead';

const setup = (responses = {}) => {
	const rec = createRecordingSender(responses);
	return { rec, senderFn: rec.sender };
};

describe('Reader family (base-runtime)', () => {
	describe('MessageRead', () => {
		it('getById sends message.getById with the message id', async () => {
			const { rec, senderFn } = setup({ 'message.getById': { id: 'm1' } });
			const result = await new MessageRead(createHostClient(senderFn)).getById('m1');

			assert.deepStrictEqual(rec.emitted(), [{ method: 'message.getById', params: { messageId: 'm1' } }]);
			assert.deepStrictEqual(result, { id: 'm1' });
		});

		it('getSenderUser returns the message sender, or undefined when the message is missing', async () => {
			const withMsg = setup({ 'message.getById': { id: 'm1', sender: { id: 'u1' } } });
			assert.deepStrictEqual(await new MessageRead(createHostClient(withMsg.senderFn)).getSenderUser('m1'), { id: 'u1' });

			const noMsg = setup({ 'message.getById': null });
			assert.strictEqual(await new MessageRead(createHostClient(noMsg.senderFn)).getSenderUser('m1'), undefined);
		});

		it('getRoom returns the message room, or undefined when the message is missing', async () => {
			const withMsg = setup({ 'message.getById': { id: 'm1', room: { id: 'r1' } } });
			assert.deepStrictEqual(await new MessageRead(createHostClient(withMsg.senderFn)).getRoom('m1'), { id: 'r1' });

			const noMsg = setup({ 'message.getById': undefined });
			assert.strictEqual(await new MessageRead(createHostClient(noMsg.senderFn)).getRoom('m1'), undefined);
		});
	});

	describe('RoomRead', () => {
		it('getMessages applies limit/showThreadMessages defaults', async () => {
			const { rec, senderFn } = setup({ 'room.getMessages': [] });
			await new RoomRead(createHostClient(senderFn)).getMessages('r1');

			assert.deepStrictEqual(rec.emitted()[0], {
				method: 'room.getMessages',
				params: { roomId: 'r1', options: { limit: 100, showThreadMessages: true } },
			});
		});

		it('getMessages rejects a limit above 100', async () => {
			const { senderFn } = setup();
			assert.throws(() => new RoomRead(createHostClient(senderFn)).getMessages('r1', { limit: 101 }), /Expected number <= 100, got 101/);
		});

		it('getMessages rejects an invalid sort key and direction', async () => {
			const { senderFn } = setup();
			assert.throws(
				() => new RoomRead(createHostClient(senderFn)).getMessages('r1', { sort: { bogus: 'asc' } as any }),
				/Invalid key "bogus"/,
			);
			// `createdAt` is a valid sortable field, so this exercises the direction check specifically.
			assert.throws(
				() => new RoomRead(createHostClient(senderFn)).getMessages('r1', { sort: { createdAt: 'sideways' } as any }),
				/Invalid sort direction/,
			);
		});

		it('getAllRooms validates limit and skip and forwards normalized options', async () => {
			const { rec, senderFn } = setup({ 'room.getAllRooms': [] });
			await new RoomRead(createHostClient(senderFn)).getAllRooms();
			assert.deepStrictEqual(rec.emitted()[0], {
				method: 'room.getAllRooms',
				params: { filters: {}, options: { limit: 100, skip: 0 } },
			});

			assert.throws(() => new RoomRead(createHostClient(setup().senderFn)).getAllRooms({}, { limit: 0 } as any), /between 1 and 100/);
			assert.throws(() => new RoomRead(createHostClient(setup().senderFn)).getAllRooms({}, { skip: -1 } as any), /Expected number >= 0/);
		});

		it('getUnreadByUser validates roomId and fills option defaults', async () => {
			const { rec, senderFn } = setup({ 'room.getUnreadByUser': [] });
			await new RoomRead(createHostClient(senderFn)).getUnreadByUser('r1', 'u1');
			assert.deepStrictEqual(rec.emitted()[0], {
				method: 'room.getUnreadByUser',
				params: { roomId: 'r1', uid: 'u1', options: { limit: 100, sort: { createdAt: 'asc' }, skip: 0, showThreadMessages: true } },
			});

			await assert.rejects(() => new RoomRead(createHostClient(setup().senderFn)).getUnreadByUser('   ', 'u1'), /non-empty string/);
		});

		it('passthrough getters forward verbatim', async () => {
			const { rec, senderFn } = setup();
			const room = new RoomRead(createHostClient(senderFn));
			await room.getById('r1');
			await room.getMembers('r1');
			await room.getUserUnreadMessageCount('r1', 'u1');
			assert.deepStrictEqual(rec.methods(), ['room.getById', 'room.getMembers', 'room.getUserUnreadMessageCount']);
		});
	});

	describe('UserRead', () => {
		it('getBySipExtension short-circuits to undefined for an empty extension (no bridge call)', async () => {
			const { rec, senderFn } = setup();
			assert.strictEqual(await new UserRead(createHostClient(senderFn)).getBySipExtension(''), undefined);
			assert.strictEqual(rec.emitted().length, 0);
		});

		it('getAppUser sends no params, whether or not the caller passes an app id', async () => {
			const a = setup();
			await new UserRead(createHostClient(a.senderFn)).getAppUser();
			assert.deepStrictEqual(a.rec.emitted()[0], { method: 'user.getAppUser', params: {} });

			const b = setup();
			await new UserRead(createHostClient(b.senderFn)).getAppUser('another-app');
			assert.deepStrictEqual(b.rec.emitted()[0], { method: 'user.getAppUser', params: {} });
		});
	});

	describe('CallHistoryRead', () => {
		it('getById forwards to getCallHistoryBridge:doGetById with the uid and the APP_ID sentinel', async () => {
			const { rec, senderFn } = setup({ 'bridges:getCallHistoryBridge:doGetById': { id: 'h1' } });
			const result = await new CallHistoryRead(senderFn).getById('h1', 'u1');

			assert.deepStrictEqual(rec.emitted(), [{ method: 'bridges:getCallHistoryBridge:doGetById', params: ['h1', 'u1', 'APP_ID'] }]);
			assert.deepStrictEqual(result, { id: 'h1' });
		});

		it('getByCallId forwards to getCallHistoryBridge:doGetByCallId with the uid and the APP_ID sentinel', async () => {
			const { rec, senderFn } = setup({ 'bridges:getCallHistoryBridge:doGetByCallId': { id: 'h1' } });
			const result = await new CallHistoryRead(senderFn).getByCallId('c1', 'u1');

			assert.deepStrictEqual(rec.emitted(), [{ method: 'bridges:getCallHistoryBridge:doGetByCallId', params: ['c1', 'u1', 'APP_ID'] }]);
			assert.deepStrictEqual(result, { id: 'h1' });
		});

		it('search forwards the filters and the pagination positionally, undefined included', async () => {
			const withArgs = setup({ 'bridges:getCallHistoryBridge:doSearch': { items: [], total: 0 } });
			await new CallHistoryRead(withArgs.senderFn).search('u1', { direction: 'inbound' }, { count: 10 });
			assert.deepStrictEqual(withArgs.rec.emitted()[0], {
				method: 'bridges:getCallHistoryBridge:doSearch',
				params: ['u1', { direction: 'inbound' }, { count: 10 }, 'APP_ID'],
			});

			const bare = setup({ 'bridges:getCallHistoryBridge:doSearch': { items: [], total: 0 } });
			await new CallHistoryRead(bare.senderFn).search('u1');
			assert.deepStrictEqual(bare.rec.emitted()[0], {
				method: 'bridges:getCallHistoryBridge:doSearch',
				params: ['u1', undefined, undefined, 'APP_ID'],
			});
		});
	});

	describe('PersistenceRead', () => {
		it('readByAssociation wraps the single association into an array', async () => {
			const { rec, senderFn } = setup({ 'persistence.readByAssociations': [] });
			const assoc = { type: 1, id: 'x' } as any;
			await new PersistenceRead(createHostClient(senderFn)).readByAssociation(assoc);
			assert.deepStrictEqual(rec.emitted()[0], {
				method: 'persistence.readByAssociations',
				params: { associations: [assoc] },
			});
		});

		it('read sends persistence.readById with the id', async () => {
			const { rec, senderFn } = setup({ 'persistence.readById': { a: 1 } });
			assert.deepStrictEqual(await new PersistenceRead(createHostClient(senderFn)).read('id1'), { a: 1 });
			assert.deepStrictEqual(rec.emitted(), [{ method: 'persistence.readById', params: { id: 'id1' } }]);
		});
	});

	describe('UploadRead', () => {
		it('getBufferById fetches the upload then its buffer (two bridge calls)', async () => {
			const { rec, senderFn } = setup({ 'bridges:getUploadBridge:doGetById': { _id: 'up1' } });
			await new UploadRead(senderFn).getBufferById('up1');
			assert.deepStrictEqual(rec.emitted(), [
				{ method: 'bridges:getUploadBridge:doGetById', params: ['up1', 'APP_ID'] },
				{ method: 'bridges:getUploadBridge:doGetBuffer', params: [{ _id: 'up1' }, 'APP_ID'] },
			]);
		});
	});

	describe('LivechatRead', () => {
		it('_fetchLivechatRoomMessages sends the room id', async () => {
			const { rec, senderFn } = setup({ 'livechat.fetchLivechatRoomMessages': [] });
			await new LivechatRead(createHostClient(senderFn))._fetchLivechatRoomMessages('r1');
			assert.deepStrictEqual(rec.emitted()[0], {
				method: 'livechat.fetchLivechatRoomMessages',
				params: { roomId: 'r1' },
			});
		});
	});

	describe('RoleRead', () => {
		it('getOneByIdOrName sends role.getOneByIdOrName with the id or name and returns the result unchanged', async () => {
			const role = { _id: 'admin', name: 'admin', scope: 'Users', description: 'Administrators', mandatory2fa: false, protected: true };
			const { rec, senderFn } = setup({ 'role.getOneByIdOrName': role });

			const result = await new RoleRead(createHostClient(senderFn)).getOneByIdOrName('admin');

			assert.deepStrictEqual(rec.emitted(), [{ method: 'role.getOneByIdOrName', params: { idOrName: 'admin' } }]);
			assert.deepStrictEqual(result, role);
		});
	});

	describe('simple passthrough readers', () => {
		it('route to their matching bridge method', async () => {
			const { rec, senderFn } = setup();
			await new CloudWorkspaceRead(senderFn).getWorkspaceToken('scope');
			new VideoConferenceRead(senderFn).getById('c1');
			await new OAuthAppsReader(senderFn).getOAuthAppById('o1');
			new ContactRead(senderFn).getById('ct1');
			await new ThreadRead(senderFn).getThreadById('t1');
			await new RoleRead(createHostClient(senderFn)).getCustomRoles();

			assert.deepStrictEqual(rec.emitted(), [
				{ method: 'bridges:getCloudWorkspaceBridge:doGetWorkspaceToken', params: ['scope', 'APP_ID'] },
				{ method: 'bridges:getVideoConferenceBridge:doGetById', params: ['c1', 'APP_ID'] },
				{ method: 'bridges:getOAuthAppsBridge:doGetByid', params: ['o1', 'APP_ID'] },
				{ method: 'bridges:getContactBridge:doGetById', params: ['ct1', 'APP_ID'] },
				{ method: 'bridges:getThreadBridge:doGetById', params: ['t1', 'APP_ID'] },
				{ method: 'role.getCustomRoles', params: {} },
			]);
		});
	});
});
