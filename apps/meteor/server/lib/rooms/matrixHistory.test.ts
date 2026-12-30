import { ok } from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage, IUpload } from '@rocket.chat/core-typings';
import { MatrixLocalSendsRaw, MessagesRaw, RoomsRaw, TrashRaw, UploadsRaw } from '@rocket.chat/models';
import { mockDatabase, mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import { MongoClient } from 'mongodb';
import sinon from 'sinon';

import { createFakeMessage, createFakeRoom, createFakeUser } from '../../../tests/mocks/data';

if (process.env.RUN_MONGO_TESTS === '1') {
	describe('Encrypted message history in Mongo', () => {
		const uri = process.env.MONGO_URL;
		ok(uri, 'MONGO_URL is required');
		const client = new MongoClient(uri);
		const db = client.db(`rc_p09_history_${randomUUID()}`);
		const trash = new TrashRaw(db);
		const messages = new MessagesRaw(db, trash);
		const rooms = new RoomsRaw(db, trash);
		const uploads = new UploadsRaw(db);
		const pending = new MatrixLocalSendsRaw(db);
		const settings = sinon.stub();
		let storage: string;
		const receiver = createFakeUser({ username: 'reader' });
		const broadcast = sinon.spy();
		const send = sinon.spy();
		const beforeDelete = sinon.spy();
		const app = sinon.spy();
		const native: IMessage['content'] = { algorithm: 'rc.v1.aes-sha2', ciphertext: 'native-body' };
		const matrix: IMessage['content'] = { algorithm: 'm.megolm.v1.aes-sha2', session_id: 'session', ciphertext: 'private-body' };
		const entry = (rid: string, content: IMessage['content'], ts: number, pinned = false) =>
			createFakeMessage({
				rid,
				t: 'e2e',
				e2e: 'pending',
				msg: '',
				content,
				ts: new Date(ts),
				pinned,
				u: { _id: 'sender', username: 'author' },
			});

		before(async () => {
			await client.connect();
			storage = await mkdtemp(join(tmpdir(), 'rc-matrix-media-'));
			await Promise.all([messages, uploads, pending, rooms].map((model) => model.createIndexes()));
			settings.withArgs('Federation_Service_Domain').returns('rc1');
			mockModel('Uploads', uploads);
			mockModel('MatrixLocalSends', pending);
			mockModel('Messages', messages);
			mockModel('Rooms', rooms);
			mockModel('Users', { findOneById: async () => receiver, findUsersByUsernames: () => ({ toArray: async () => [] }) });
			mockModel('ReadReceipts', { removeByMessageIds: sinon.stub(), removeByMessageId: sinon.stub() });
			mockModel('ReadReceiptsArchive', { removeByMessageIds: sinon.stub(), removeByMessageId: sinon.stub() });
			mock.module('@rocket.chat/core-services', { exports: { api: { broadcast }, Message: { beforeDelete }, ClientSafeError } });
			mock.module('@rocket.chat/apps', {
				exports: { Apps: { self: { triggerEvent: app } }, AppEvents: { IPreMessageDeletePrevent: 'pre', IPostMessageDeleted: 'post' } },
			});
			mock.module('../callbacks', { exports: { callbacks: { run: sinon.stub() } } });
			mock.module('../authorization/canDeleteMessage', { exports: { canDeleteMessageAsync: sinon.stub() } });
			mockDatabase({ db, client });
			mock.module('../../settings', { exports: { settings: { get: settings } } });
			mock.module('./deleteRoom', { exports: { deleteRoom: sinon.stub() } });
			mock.module('../authorization/canAccessRoom', { exports: { canAccessRoomIdAsync: async () => true } });
			const store = {
				async deleteById(id: string) {
					await unlink(join(storage, id));
					await uploads.deleteFile(id);
				},
			};
			mock.module('../media/file-upload', { exports: { FileUpload: { getStore: () => store } } });
			mock.module('../notifyListener', { exports: { notifyOnRoomChangedById: sinon.stub(), notifyOnMessageChange: sinon.stub() } });
			mock.module('../notifications/email/api', { exports: { send } });
			mock.module('../messaging/Message', { exports: { Message: { parse: (message: IMessage) => message.content?.ciphertext } } });
			mock.module('../i18n', { exports: { i18n: { t: (key: string) => key } } });
			// Authorize the test device independently of the federated room service.
			const { isCurrentMatrixAudience } = await import('../messages/matrixEnvelope');
			isCurrentMatrixAudience.patch(async () => true);
		});

		after(async () => {
			mock.restoreAll();
			await rm(storage, { recursive: true, force: true });
			await db.dropDatabase();
			await client.close();
		});

		// Load consumers after their Meteor services have been isolated for this suite.
		it('keeps delete hooks internal for Matrix and leaves native app events intact', async () => {
			const { deleteMessage } = await import('../messages/deleteMessage');
			const rid = 'delete';
			await rooms.insertOne(createFakeRoom({ _id: rid, t: 'd', msgs: 2 }));
			for (const content of [matrix, native]) {
				const message = entry(rid, content, 1000);
				await messages.insertOne(message);
				await deleteMessage(message, receiver);
				expect(await messages.findOneById(message._id)).to.equal(null);
			}
			expect(beforeDelete.args.map(([message]) => message.content)).to.deep.equal([matrix, native]);
			expect(app.args.map(([event, message]) => [event, message.content])).to.deep.equal([
				['pre', native],
				['post', native],
			]);
		});

		it('omits Megolm history before paging by sender, not native results', async () => {
			const { messageSearch } = await import('../../meteor-methods/messages/messageSearch');
			const control = entry('search', native, 1000);
			await messages.insertOne(control);
			await messages.insertOne(entry('search', matrix, 2000));
			const result = await messageSearch(receiver._id, 'from:author', 'search', 1);
			ok(result);
			expect(result.message?.docs.map(({ _id }) => _id)).to.deep.equal([control._id]);
		});

		it('keeps combined native search operators, ordering, offsets and hidden-message exclusions', async () => {
			const { messageSearch } = await import('../../meteor-methods/messages/messageSearch');
			const rid = 'operators';
			const control = createFakeMessage({
				rid,
				ts: new Date('2025-03-10T12:00:00Z'),
				u: { _id: 'sender', username: 'author' },
				msg: 'Sample message',
				mentions: [{ _id: 'mentioned', username: 'reader' }],
				starred: [{ _id: receiver._id }],
				pinned: true,
				location: { type: 'Point', coordinates: [0, 0] },
				urls: [{ url: 'https://example.test', meta: {} }],
				attachments: [{ title: 'Q1-review', description: 'Report' }],
			});
			const second = { ...control, _id: 'second', ts: new Date('2025-03-10T13:00:00Z') };
			await messages.insertOne(control);
			await messages.insertOne({ ...control, _id: 'hidden', _hidden: true });
			await messages.insertOne({ ...control, _id: 'deleted', t: 'rm' });
			await messages.insertOne({ ...control, _id: 'other', rid: 'other' });
			await messages.insertOne({ ...control, _id: 'outside', ts: new Date('2025-03-09T12:00:00Z') });
			await messages.insertOne(second);
			const terms =
				'from:author mention:reader has:star has:url has:pin has:location file-title:Q1-review file-desc:report on:10-03-2025 order:asc /sample/i';
			const result = await messageSearch(receiver._id, terms, rid, 5, 1);
			ok(result);
			expect(result.message?.docs.map(({ _id }) => _id)).to.deep.equal([second._id]);
		});

		it('exports a generic notice in JSON, HTML and email and never renders the original Matrix content', async () => {
			const { exportRoomMessages } = await import('../dataExport/exportRoomMessagesToFile');
			const { sendViaEmail } = await import('../dataExport/sendViaEmail');
			const encrypted = entry('export', matrix, 1000);
			const control = entry('export', native, 2000);
			await messages.insertOne(encrypted);
			await messages.insertOne(control);
			for (const format of ['json', 'html'] as const) {
				const result = await exportRoomMessages('export', format, 0, 10, receiver);
				expect(result.messages[0]).to.include('Encrypted_message').and.not.include('private-body');
				expect(result.messages[1]).not.to.include('Encrypted_message');
				expect(result.uploads).to.deep.equal([]);
			}
			await sendViaEmail(
				{
					rid: 'export',
					messages: [encrypted._id, control._id],
					toEmails: ['reader@example.test'],
					toUsers: [],
					subject: 'archive',
					language: 'en',
				},
				receiver,
			);
			expect(send.firstCall.args[0].html).to.include('Encrypted_message').and.include('native-body').and.not.include('private-body');
		});

		const bytes = Buffer.from([0x83, 0x90, 0x92, 0xee, 0xc3]);
		const roomFor = (rid: string) =>
			createFakeRoom({
				_id: rid,
				t: 'p',
				federated: true,
				msgs: 5,
				federation: { version: 1, mrid: `!${rid}:rc1`, origin: 'rc1', encryption: { algorithm: 'm.megolm.v1.aes-sha2' } },
			});
		const stage = async (rid: string, extra: Partial<IUpload> = {}) => {
			const _id = randomUUID();
			const mediaId = randomUUID().replaceAll('-', '');
			await writeFile(join(storage, _id), bytes);
			await uploads.insertOne({
				_id,
				userId: 'sender',
				rid,
				complete: true,
				type: 'application/octet-stream',
				name: `${mediaId}.bin`,
				size: bytes.length,
				expiresAt: new Date(Date.now() + 60_000),
				federation: { encrypted: true, serverName: 'rc1', mrid: `!${rid}:rc1`, mediaId, mxcUri: `mxc://rc1/${mediaId}` },
				...extra,
			});
			return { _id, mediaId };
		};
		const admit = async (message: IMessage, matrixMediaId?: string) => {
			const { insertMatrixMessage } = await import('../messages/matrixLocalSend');
			return insertMatrixMessage(message, roomFor(message.rid), message.u, {
				matrixMediaId,
				matrixDevice: { id: 'RC1', revision: '1'.repeat(64) },
				matrixAudience: 'a'.repeat(64),
			});
		};
		const attach = async (rid: string, ts: number, pinned = false) => {
			const file = await stage(rid);
			const message = entry(rid, matrix, ts, pinned);
			await admit(message, file.mediaId);
			return { ...file, message };
		};
		const checkBytes = async (file: { _id: string; mediaId: string }, retained: boolean) => {
			const stored = await uploads.findByFederationMediaIdAndServerName(file.mediaId, 'rc1');
			expect(stored?._id).to.equal(retained ? file._id : undefined);
			const content = readFile(join(storage, file._id));
			if (retained) expect(await content).to.deep.equal(bytes);
			else await expect(content).to.be.rejectedWith('ENOENT');
		};

		it('binds only the authorized local upload transactionally and acknowledges only an exact media replay', async () => {
			const rid = 'claim';
			const file = await attach(rid, 1000);
			const stored = await uploads.findOneById(file._id);
			expect(stored?.message_id).to.equal(file.message._id);
			expect(stored).not.to.have.property('expiresAt');
			expect(await uploads.findPaginatedWithoutThumbs({ rid }).totalCount).to.equal(0);
			const saved = await messages.findOneById(file.message._id);
			expect(saved).not.to.have.property('files');
			expect(JSON.stringify(saved)).not.to.include(file.mediaId);
			expect((await admit(file.message, file.mediaId)).replay?._id).to.equal(file.message._id);
			const other = await stage(rid);
			expect(await uploads.findByFederationMediaIdAndServerName(other.mediaId, 'rc1')).to.equal(null);
			for (const id of [other.mediaId, undefined]) await expect(admit(file.message, id)).to.be.rejectedWith(ClientSafeError);
			ok(saved);
			const proof = await pending.findOneById(saved._id);
			ok(proof);
			await client.withSession((session) =>
				messages.setPendingMatrixEnvelope(
					saved,
					{ version: 1, sender: proof.sender, eventId: '$committed', originServerTs: 1000 },
					{ session },
				),
			);
			await pending.removeAdmission(saved._id, proof.admissionId);
			expect((await admit(file.message, file.mediaId)).replay?.federation?.eventId).to.equal('$committed');
			await expect(admit(file.message, other.mediaId)).to.be.rejectedWith(ClientSafeError);
			for (const invalid of [
				file,
				await stage('other'),
				await stage(rid, { userId: 'other' }),
				await stage(rid, { complete: false }),
				await stage(rid, { expiresAt: new Date(0) }),
				await stage(rid, { federation: undefined }),
			]) {
				const draft = entry(rid, matrix, 1000);
				await expect(admit(draft, invalid.mediaId)).to.be.rejectedWith(ClientSafeError);
				expect(await messages.findOneById(draft._id)).to.equal(null);
				expect(await pending.findOneById(draft._id)).to.equal(null);
			}
			expect((await uploads.findOneById(other._id))?.message_id).to.equal(undefined);
		});

		it('expires only eligible local attachment bytes without touching the encrypted message, pins or newer uploads', async () => {
			const { cleanRoomHistory } = await import('./cleanRoomHistory');
			const rid = 'files-only';
			const pin = await attach(rid, 1000, true);
			const expired = await attach(rid, 2000);
			const fresh = await attach(rid, 3000);
			const another = await attach('elsewhere', 1000);
			const options = { rid, latest: new Date(3000), inclusive: false, filesOnly: true, limit: 1 };
			expect(await cleanRoomHistory({ ...options, fromUsers: ['someone-else'] })).to.equal(0);
			expect(await cleanRoomHistory({ ...options, fromUsers: ['author'] })).to.equal(1);
			await checkBytes(expired, false);
			for (const file of [pin, fresh, another]) await checkBytes(file, true);
			const saved = await messages.findOneById(expired.message._id);
			expect(saved?.content).to.deep.equal(matrix);
			expect(saved?.attachments).to.be.undefined;
			expect(await cleanRoomHistory(options)).to.equal(0);
			expect(await cleanRoomHistory({ ...options, excludePinned: false })).to.equal(1);
			await checkBytes(pin, false);
		});

		it('applies the files-only limit across native files and opaque local uploads', async () => {
			const { cleanRoomHistory } = await import('./cleanRoomHistory');
			const rid = 'mixed';
			const media = await attach(rid, 1000);
			const nativeUpload = await stage(rid, { federation: undefined });
			const file = { _id: nativeUpload._id, name: 'file.bin', size: bytes.length, format: 'bin', type: 'application/octet-stream' };
			const control = { ...entry(rid, native, 1000), files: [file], file };
			await messages.insertOne(control);
			const options = { rid, filesOnly: true, limit: 1 };
			expect(await cleanRoomHistory(options)).to.equal(1);
			expect(await uploads.findOneById(nativeUpload._id)).to.equal(null);
			expect((await messages.findOneById(control._id))?.content).to.deep.equal(native);
			await checkBytes(media, true);
			expect(await cleanRoomHistory(options)).to.equal(1);
			await checkBytes(media, false);
		});

		it('removes bytes only for the messages actually erased by a bounded history pass', async () => {
			const { cleanRoomHistory } = await import('./cleanRoomHistory');
			const rid = 'bounded';
			await rooms.insertOne(roomFor(rid));
			const files = [await attach(rid, 1000), await attach(rid, 2000), await attach(rid, 3000, true)];
			expect(await cleanRoomHistory({ rid, limit: 1 })).to.equal(1);
			for (const file of files) await checkBytes(file, Boolean(await messages.findOneById(file.message._id)));
			await checkBytes(files[2], true);
		});

		it('erases a reported attachment even without clear file metadata', async () => {
			const { deleteReportedMessages } = await import('../moderation/deleteReportedMessages');
			const reported = await attach('reported', 1000);
			await deleteReportedMessages([reported.message], receiver);
			await checkBytes(reported, false);
			expect(await messages.findOneById(reported.message._id)).to.equal(null);
		});

		it('removes local bytes on hard delete, and hides retained bytes until history expires', async () => {
			const { deleteMessage } = await import('../messages/deleteMessage');
			const { cleanRoomHistory } = await import('./cleanRoomHistory');
			const rid = 'erase';
			await rooms.insertOne(roomFor(rid));
			const hard = await attach(rid, 1000);
			await deleteMessage(hard.message, receiver);
			await checkBytes(hard, false);
			const retained = await attach(rid, 2000);
			settings.withArgs('Message_KeepHistory').returns(true);
			try {
				await deleteMessage(retained.message, receiver);
			} finally {
				settings.withArgs('Message_KeepHistory').returns(false);
			}
			expect(await uploads.findByFederationMediaIdAndServerName(retained.mediaId, 'rc1')).to.equal(null);
			expect(await readFile(join(storage, retained._id))).to.deep.equal(bytes);
			await cleanRoomHistory({ rid });
			await checkBytes(retained, false);
		});

		for (const content of [native, matrix]) {
			it(`prunes ${content.algorithm} locally, preserving pins, restoring lastMessage and archiving only the envelope`, async () => {
				const { cleanRoomHistory } = await import('./cleanRoomHistory');
				const rid = content.algorithm;
				const pinned = entry(rid, content, 1000, true);
				const expired = entry(rid, content, 2000);
				await messages.insertOne(pinned);
				await messages.insertOne(expired);
				await rooms.insertOne(createFakeRoom({ _id: rid, t: 'p', msgs: 2, lastMessage: expired }));
				expect(await cleanRoomHistory({ rid, latest: new Date(3000), filesOnly: true })).to.equal(0);
				expect(await cleanRoomHistory({ rid, latest: new Date(3000) })).to.equal(1);
				expect(await messages.findOneById(expired._id)).to.equal(null);
				const room = await rooms.findOneById(rid);
				expect(room?.lastMessage?._id).to.equal(pinned._id);
				expect(room?.msgs).to.equal(1);
				const archived = await trash.findOneById(expired._id);
				expect(archived?.content).to.deep.equal(content);
				expect(archived?.msg).to.equal('');
				expect(broadcast.lastCall.args[2].ids).to.deep.equal([expired._id]);
				expect(JSON.stringify(broadcast.lastCall.args)).not.to.include(content.ciphertext);
			});
		}
	});
}
