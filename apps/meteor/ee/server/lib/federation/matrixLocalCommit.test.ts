import { ok, rejects } from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { after, before, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage, IRoomNativeFederated, IUser } from '@rocket.chat/core-typings';
import { EventRejectedError, FederationMatrix, federationSDK, setupFederationMatrix } from '@rocket.chat/federation-matrix';
import { MatrixError, type PersistentEventBase, roomIdSchema, userIdSchema } from '@rocket.chat/federation-sdk';
import { MatrixLocalSendsRaw, MessagesRaw, TrashRaw, UploadsRaw, UsersRaw, registerModel } from '@rocket.chat/models';
import { mockDatabase, mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import { MongoClient } from 'mongodb';
import nacl from 'tweetnacl';

import { matrixDeviceId } from '../../../../server/lib/messages/matrixDeviceId';
import type { SendMessageOptions } from '../../../../server/lib/messages/sendMessage';
import { matrixAudience, resolveMatrixDeviceRoom } from '../../api/matrixDeviceRoom';

const worker = process.env.RC_MATRIX_COMMIT_WORKER;
const server = 'rc.test';
const sender = userIdSchema.parse('@alice:rc.test');
const deviceId = matrixDeviceId('login');
const user = { _id: 'uid', username: 'alice', active: true, roles: ['user'], type: 'user', createdAt: new Date(), _updatedAt: new Date() };
const algorithm = 'm.megolm.v1.aes-sha2';
const message = (_id: string) => ({ _id, t: 'e2e', content: { algorithm, session_id: 'session', ciphertext: `encrypted-${_id}` } });
const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64').replace(/=+$/, '');

async function prepareRoom() {
	const keys = nacl.sign.keyPair();
	const signing = `ed25519:${deviceId}`;
	const device = {
		algorithms: ['m.olm.v1.curve25519-aes-sha2', algorithm],
		device_id: deviceId,
		keys: { [`curve25519:${deviceId}`]: base64(nacl.box.keyPair().publicKey), [signing]: base64(keys.publicKey) },
		user_id: sender,
	};
	const signature = base64(nacl.sign.detached(Buffer.from(JSON.stringify(device)), keys.secretKey));
	await federationSDK.e2ee.client(
		sender,
		deviceId,
		'upload',
		{
			device_keys: { ...device, signatures: { [sender]: { [signing]: signature } } },
		},
		[sender],
	);
	const { room_id } = await federationSDK.createRoom(sender, 'recovery', 'invite');
	const roomId = roomIdSchema.parse(room_id);
	await federationSDK.sendStateEvent(roomId, 'm.room.encryption', '', { algorithm }, sender);
	return roomId;
}

describe('Encrypted Matrix reply edit receipts', () => {
	const room: IRoomNativeFederated = {
		_id: 'room' as IRoomNativeFederated['_id'],
		_updatedAt: new Date(0),
		u: user,
		usersCount: 1,
		msgs: 0,
		t: 'p',
		federated: true,
		federation: { mrid: '!room:rc.test', version: 1, origin: server, encryption: { algorithm } },
	};
	const original = {
		_id: 'reply',
		rid: room._id,
		ts: new Date(0),
		_updatedAt: new Date(0),
		u: user,
		t: 'e2e',
		msg: '',
		content: {
			algorithm,
			'session_id': 'session',
			'ciphertext': 'encrypted-reply',
			'm.relates_to': { 'm.in_reply_to': { event_id: '$older' } },
		},
		federation: { version: 1, eventId: '$reply', sender, originServerTs: 1 },
	} satisfies IMessage;
	const content = {
		algorithm,
		'session_id': 'session',
		'ciphertext': 'encrypted-edit',
		'm.relates_to': { rel_type: 'm.replace', event_id: '$reply' },
	} as const;
	const replacement = { content, sender, eventId: '$edit', originServerTs: 2 };

	before(() => {
		mockModel('Messages', { findOneById: async () => ({ ...original, federation: { ...original.federation, replacement } }) });
		mockModel('Rooms', { findOneById: async () => room });
		mock.module('@rocket.chat/federation-matrix', {
			exports: {
				federationSDK: {
					getEncryptedEventReceipt: async () => ({ eventId: '$edit', originServerTs: 2 }),
					getLatestEncryptedReplacement: async () => replacement,
				},
			},
		});
		mock.module('../../api/matrixDelivery', { exports: { matrixDeliveryEnabled: () => true } });
		mock.module('./matrixDeviceLifecycle', { exports: {} });
		mock.module('../../../../server/lib/authorization/canSendMessage', { exports: {} });
		mock.module('../../../../server/lib/authorization/hasPermission', { exports: {} });
		mock.module('../../../../server/lib/i18n', { exports: {} });
		mock.module('../../../../server/lib/notifyListener', { exports: {} });
		mock.module('../../../../server/settings', { exports: {} });
	});
	after(() => mock.restoreAll());

	it('acknowledges the replacement without replacing the original reply target', async () => {
		// The receipt and projection must use the isolated Matrix services above.
		const { matrixEditDigest } = await import('../../../../server/lib/messages/matrixLocalSend');
		const { commitLocalMatrixEdit } = await import('./matrixLocalCommit');
		const edited = await commitLocalMatrixEdit(
			{
				_id: 'edit',
				admissionId: 'admission',
				sender,
				deviceId,
				roomId: room.federation.mrid,
				revision: 'rev',
				audience: 'audience',
				nextAttempt: new Date(0),
				digest: matrixEditDigest(original, content),
				edit: { originalId: original._id, content },
			},
			original,
			room,
		);
		expect(edited.content).to.deep.equal(original.content);
		expect(edited.federation?.replacement?.content).to.deep.equal(content);
	});
});

if (process.env.RUN_MONGO_TESTS === '1')
	describe('Matrix local commit', () => {
		const uri = process.env.MONGO_URL;
		ok(uri, 'MONGO_URL is required for Matrix commit tests');
		const client = new MongoClient(uri, { monitorCommands: true });
		const db = client.db(worker ? process.env.RC_MATRIX_COMMIT_DB : `rc_local_commit_${randomUUID()}`);
		let messages: MessagesRaw;
		let pending: MatrixLocalSendsRaw;

		before(async () => {
			await client.connect();
			mockDatabase({ db, client });
			messages = new MessagesRaw(db, new TrashRaw(db));
			pending = new MatrixLocalSendsRaw(db);
			await Promise.all([messages.createIndexes(), pending.createIndexes()]);
			registerModel('IMessagesModel', messages);
			registerModel('IMatrixLocalSendsModel', pending);
			registerModel('IUploadsModel', new UploadsRaw(db));
		});

		after(async () => {
			mock.restoreAll();
			if (!worker) await db.dropDatabase();
			await client.close();
		});

		async function runWorker(phase: string, kill = false, database = db.databaseName) {
			const child = spawn(process.execPath, [...process.execArgv, '--test-force-exit', __filename], {
				env: { ...process.env, RC_MATRIX_COMMIT_DB: database, RC_MATRIX_COMMIT_WORKER: phase },
				timeout: 15_000,
			});
			let output = '';
			child.stdout.on('data', (data) => {
				output += data;
			});
			child.stderr.on('data', (data) => {
				output += data;
			});
			expect(await once(child, 'exit'), output).to.deep.equal(kill ? [null, 'SIGKILL'] : [0, null]);
		}

		if (!worker) {
			it('keeps uncertain admissions and honors committed receipts even after definitive denial', async () => {
				const isolated = client.db(`rc_local_denial_${randomUUID()}`);
				try {
					await runWorker('denials', false, isolated.databaseName);
				} finally {
					await isolated.dropDatabase();
				}
			});

			it('keeps an encrypted thread reply in place across retries and edits', async () => {
				const isolated = client.db(`rc_local_thread_${randomUUID()}`);
				try {
					await runWorker('threads', false, isolated.databaseName);
				} finally {
					await isolated.dropDatabase();
				}
			});

			it('keeps edits private until admitted and recovers only the original message', async () => {
				const isolated = client.db(`rc_local_edit_${randomUUID()}`);
				try {
					await runWorker('edits', false, isolated.databaseName);
				} finally {
					await isolated.dropDatabase();
				}
			});
			it('survives SIGKILL before the hook and after SDK commit; a revoked login may project but cannot send', async () => {
				await runWorker('insert', true);
				const saved = await messages.findOneById('one');
				const work = await pending.findOneById('one');
				expect(saved?.content).to.deep.equal(message('one').content);
				ok(work, 'Missing authorization after RC insert');
				expect(work.deviceId).to.equal(deviceId);
				expect(JSON.stringify(saved)).not.to.include(work.audience);
				expect(JSON.stringify(work)).not.to.include('encrypted-one');
				const events = db.collection<{ _id: string }>('rocketchat_federation_events');
				const encrypted = { 'event.type': 'm.room.encrypted' };
				expect(await events.countDocuments(encrypted)).to.equal(0);
				await runWorker('admit', true);
				const committed = await events.findOne(encrypted);
				ok(committed, 'Missing encrypted PDU after SDK commit');
				expect((await messages.findOneById('one'))?.federation).to.equal(undefined);
				expect((await pending.findOneById('one'))?.admissionId).to.equal(work.admissionId);
				await runWorker('recover');
				expect((await messages.findOneById('one'))?.federation).to.include({ sender, eventId: committed._id });
				expect(await events.countDocuments({ ...encrypted, 'event.content.ciphertext': 'encrypted-one' })).to.equal(1);
				expect(await events.countDocuments({ ...encrypted, 'event.content.ciphertext': 'encrypted-race' })).to.equal(1);
				expect(await events.countDocuments({ ...encrypted, 'event.content.ciphertext': 'encrypted-backlog' })).to.equal(1);
				expect(await events.countDocuments({ ...encrypted, 'event.content.ciphertext': 'encrypted-normal' })).to.equal(1);
				expect(await events.countDocuments(encrypted)).to.equal(4);
				expect(await messages.findOneById('unsent')).to.equal(null);
				expect(await pending.findOneById('unsent')).to.equal(null);
				expect(await pending.findOneById('one')).to.equal(null);
			});
			return;
		}

		async function resumeRoom() {
			const original = await pending.findOneById('one');
			ok(original, 'Missing the send queued by the previous worker');
			return roomIdSchema.parse(original.roomId);
		}

		it('runs the RC save and recovery paths across independent SDK and Meteor Mongo clients', async () => {
			const url = new URL(uri);
			url.pathname = `/${db.databaseName}`;
			process.env.MONGO_URL = url.href;
			await setupFederationMatrix();
			federationSDK.setConfig({
				instanceId: worker,
				serverName: server,
				port: 8448,
				version: '1',
				matrixDomain: server,
				keyRefreshInterval: 60,
				signingKey: `ed25519 1 ${base64(nacl.sign.keyPair().secretKey.slice(0, 32))}`,
				signingKeyPath: '',
				media: {
					maxFileSize: 1024,
					allowedMimeTypes: [],
					enableThumbnails: false,
					rateLimits: { uploadPerMinute: 1, downloadPerMinute: 1 },
				},
				invite: { allowedEncryptedRooms: true, allowedNonPrivateRooms: false },
				edu: { processTyping: false, processPresence: false },
			});
			const initialize = ['insert', 'edits', 'threads', 'denials'].includes(worker);
			const mrid = initialize ? await prepareRoom() : await resumeRoom();
			const room: IRoomNativeFederated = {
				_id: 'room' as IRoomNativeFederated['_id'],
				_updatedAt: new Date(),
				u: user,
				usersCount: 1,
				msgs: 0,
				t: 'p',
				federated: true,
				federation: { mrid, version: 1, origin: server, encryption: { algorithm } },
			};
			const state = await federationSDK.getLatestRoomState(mrid);
			const context = resolveMatrixDeviceRoom(sender, room, state, 'send');
			ok(context, 'Missing Matrix send context');
			const revision = await federationSDK.e2ee.revision(context.peers);
			const options = {
				matrixDevice: { id: deviceId, revision },
				matrixMembership: context.membership,
				matrixAudience: matrixAudience(mrid, state, revision),
			};
			let enabled = true;
			let licensed = true;
			const users = new UsersRaw(db);
			await users.createIndexes();
			registerModel('IUsersModel', users);
			if (initialize) {
				await users.insertOne(user);
				await users.addLoginToken(user._id, { hashedToken: 'login', when: new Date() });
			}
			let subscribed = true;
			let allowed = true;
			mockModel('Rooms', { findOneById: async () => room });
			mockModel('Subscriptions', {
				findOneByRoomIdAndUserId: async () => (subscribed ? {} : { status: 'banned' }),
				addUnreadThreadByRoomIdAndUserIds: async () => undefined,
			});
			mockModel('Settings', { getValueById: async () => 90 });
			const failures: string[] = [];
			mock.module('../../../../server/lib/i18n', { exports: { i18n: { t: (key: string) => key } } });
			mock.module('@rocket.chat/core-services', {
				exports: {
					ClientSafeError,
					Message: { beforeSave: ({ message }: { message: IMessage }) => message },
					api: {
						broadcast: (event: string, uid: string, rid: string, data: { msg: string }) => {
							if (event === 'notify.ephemeralMessage' && uid === user._id && rid === room._id) failures.push(data.msg);
						},
					},
					FederationMatrix: { canUserAccessFederation: async () => allowed },
				},
			});
			mock.module('@rocket.chat/apps', { exports: { Apps: {} } });
			mock.module('@rocket.chat/license', { exports: { License: { hasModule: () => licensed } } });
			const policy: Record<string, string | boolean | number> = {
				Federation_Service_Domain: server,
				Message_AllowEditing: true,
				Message_AllowEditing_BlockEditInMinutes: 0,
			};
			mock.module('../../../../server/settings', {
				exports: { settings: { get: (name: string) => policy[name] ?? enabled, watch: mock.fn() } },
			});
			let service: FederationMatrix;
			const foreground: string[] = [];
			mock.module('../../../../server/hooks/messages/afterSaveMessage', {
				exports: {
					afterSaveMessage: async (
						saved: IMessage,
						_room: IRoomNativeFederated,
						_sender: IUser,
						context: { options: SendMessageOptions },
					) => {
						if (saved._id === 'one') process.kill(process.pid, 'SIGKILL');
						if (saved._id === 'delayed-reply') throw new Error('Interrupted before federation');
						if (worker === 'edits' || worker === 'threads' || ['backlog', 'normal', 'rejected'].includes(saved._id)) {
							if (!saved.federation?.eventId) await service.sendMessage(saved, room, user);
							if (worker === 'threads' && saved.tmid) {
								if (saved._id === 'racing-reply') {
									await pending.updateOne({ _id: saved._id }, { $set: { nextAttempt: new Date(0) } });
									await recoverLocalMatrixMessages();
								}
								// The native thread hook must load after this worker isolates the notification services.
								const { processThreads } = await import('../../../../server/hooks/messages/processThreads');
								await processThreads(saved, room, context.options);
							}
							foreground.push(saved._id);
						}
					},
				},
			});
			const published: IMessage[] = [];
			let interruptPublication = 'backlog';
			const notifyOnMessageChange = async ({ id }: { id: string }) => {
				const saved = await messages.findOneById(id);
				ok(saved?.federation?.eventId, 'Recovery must publish only after projection commits');
				if (id === interruptPublication) {
					interruptPublication = '';
					throw new Error('Room stream unavailable');
				}
				published.push(saved);
			};
			mock.module('../../../../server/lib/notifyListener', {
				exports: {
					notifyOnRoomChangedById: () => undefined,
					notifyOnMessageChange,
					notifyOnSubscriptionChangedByRoomIdAndUserIds: mock.fn(),
				},
			});
			mock.module('../../../../server/lib/uikit/reportInvalidBlocks', { exports: { reportInvalidBlocks: () => undefined } });
			const grants = new Set<string>();
			mock.module('../../../../server/lib/authorization/hasPermission', {
				exports: {
					hasPermissionAsync: async (_id: string, permission: string) => grants.has(permission),
				},
			});
			let canSend = true;
			mock.module('../../../../server/lib/authorization/canAccessRoom', {
				exports: {
					canAccessRoomAsync: async (_room: unknown, account: IUser) => {
						expect(account.type).to.equal('user');
						expect(account.services).to.equal(undefined);
						return canSend;
					},
				},
			});
			mock.module('../../../../server/lib/rooms/roomCoordinator', {
				exports: {
					roomCoordinator: { getRoomDirectives: () => ({ allowMemberAction: () => false }) },
				},
			});
			mock.module('../../../../server/lib/media/file-upload', { exports: {} });
			mock.module('../../../../server/lib/messaging/validateCustomMessageFields', { exports: {} });
			// These modules must capture the isolated Meteor services and the worker's real Mongo client.
			const { isCurrentMatrixAudience } = await import('../../../../server/lib/messages/matrixEnvelope');
			const { commitMatrixEdit } = await import('../../../../server/lib/messages/matrixLocalSend');
			const { commitLocalMatrixEdit, commitLocalMatrixMessage, recoverLocalMatrixMessages, hasCurrentMatrixAudience } =
				await import('./matrixLocalCommit');
			commitMatrixEdit.patch((_prev, ...args) => commitLocalMatrixEdit(...args));
			isCurrentMatrixAudience.patch((_prev, ...args) => hasCurrentMatrixAudience(...args));
			const { sendMessage } = await import('../../../../server/lib/messages/sendMessage');
			service = new FederationMatrix(commitLocalMatrixMessage);
			if (worker === 'denials') return exerciseDenials();

			async function cancelDuringAdmission() {
				const id = 'cancel-during-admission';
				await sendMessage(user, message(id), room, options);
				const work = await pending.findOneById(id);
				ok(work);
				const mark = pending.markCommitted.bind(pending);
				mock.method(
					pending,
					'markCommitted',
					async (...args: Parameters<typeof mark>) => {
						subscribed = false;
						try {
							await rejects(commitLocalMatrixMessage(id), { message: 'Matrix subscription unavailable' });
						} finally {
							subscribed = true;
						}
						return mark(...args);
					},
					{ times: 1 },
				);
				await rejects(commitLocalMatrixMessage(id), /Matrix send (access revoked|cancelled)/);
				expect(await federationSDK.getEncryptedEventReceipt(work.admissionId, work.digest)).to.equal(null);
				expect(await messages.findOneById(id)).to.equal(null);
				expect(await pending.findOneById(id)).to.equal(null);
			}

			async function commitBeforeCancellation() {
				const id = 'committed-before-cancellation';
				await sendMessage(user, message(id), room, options);
				const work = await pending.findOneById(id);
				ok(work);
				const admit = federationSDK.admitEncryptedEvent.bind(federationSDK);
				mock.method(
					federationSDK,
					'admitEncryptedEvent',
					async (...args: Parameters<typeof admit>) => {
						await admit(...args);
						// The cancelling worker already read a negative receipt before the other worker committed.
						mock.method(federationSDK, 'getEncryptedEventReceipt', async () => null, { times: 1 });
						throw new MatrixError('M_FORBIDDEN', 'Stale denial');
					},
					{ times: 1 },
				);
				await rejects(commitLocalMatrixMessage(id), { message: 'Matrix receipt awaiting projection' });
				const receipt = await federationSDK.getEncryptedEventReceipt(work.admissionId, work.digest);
				ok(receipt);
				expect((await commitLocalMatrixMessage(id)).eventId).to.equal(receipt.eventId);
				expect((await messages.findOneById(id))?.federation?.eventId).to.equal(receipt.eventId);
				await pending.removeAdmission(id, work.admissionId);
			}

			async function exerciseDenials() {
				await cancelDuringAdmission();
				await commitBeforeCancellation();
				const id = 'uncertain';
				await sendMessage(user, message(id), room, options);
				const work = await pending.findOneById(id);
				ok(work);
				for (const failure of [
					new Error('Inactive Matrix device'),
					new Error('error-not-allowed'),
					Object.assign(new Error('connection lost'), { name: 'EventRejectedError' }),
					new MatrixError('M_INVALID_PARAM', 'Stale Matrix device revision'),
					new Error('unrecognized admission failure'),
				]) {
					mock.method(
						federationSDK,
						'admitEncryptedEvent',
						async () => {
							throw failure;
						},
						{ times: 1 },
					);
					await rejects(commitLocalMatrixMessage(id), (error) => error === failure);
					expect(await pending.findOneById(id)).to.deep.equal(work);
				}
				mock.method(
					federationSDK,
					'admitEncryptedEvent',
					async () => {
						mock.method(
							federationSDK,
							'getEncryptedEventReceipt',
							async () => {
								throw new TypeError('Conflicting Matrix message receipt');
							},
							{ times: 1 },
						);
						throw new MatrixError('M_FORBIDDEN', 'Access revoked while receipt store was unavailable');
					},
					{ times: 1 },
				);
				await pending.updateOne({ _id: id }, { $set: { nextAttempt: new Date(0) } });
				await recoverLocalMatrixMessages();
				expect((await pending.findOneById(id))?.admissionId).to.equal(work.admissionId);
				expect((await messages.findOneById(id))?.content).to.deep.equal(message(id).content);
				expect(failures).to.deep.equal([]);

				const admit = federationSDK.admitEncryptedEvent.bind(federationSDK);
				mock.method(
					federationSDK,
					'admitEncryptedEvent',
					async (...args: Parameters<typeof admit>) => {
						await admit(...args);
						throw new MatrixError('M_STALE_REVISION', 'Device changed after concurrent commit');
					},
					{ times: 1 },
				);
				await pending.updateOne({ _id: id }, { $set: { nextAttempt: new Date(0) } });
				await recoverLocalMatrixMessages();
				const receipt = await federationSDK.getEncryptedEventReceipt(work.admissionId, work.digest);
				ok(receipt);
				expect(published.map((saved) => saved.federation?.eventId)).to.deep.equal([receipt.eventId]);
				expect(await pending.findOneById(id)).to.equal(null);
				expect(failures).to.deep.equal([]);

				const quote = {
					...message('rejected'),
					content: { ...message('rejected').content, 'm.relates_to': { 'm.in_reply_to': { event_id: receipt.eventId } } },
				};
				mock.method(
					federationSDK,
					'admitEncryptedEvent',
					async () => {
						await messages.removeById(id);
						throw new MatrixError('M_FORBIDDEN', 'Quote target was removed');
					},
					{ times: 1 },
				);
				await expect(sendMessage(user, quote, room, options))
					.to.be.rejectedWith(ClientSafeError)
					.and.eventually.have.property('error', 'error-not-allowed');
				expect(await pending.findOneById(quote._id)).to.equal(null);
				expect(await messages.findOneById(quote._id)).to.equal(null);
				expect(await messages.trashFindOneById(quote._id)).to.equal(null);
				ok(await messages.trashFindOneById(id), 'Normal deletes must still enter trash');

				const changes = ['admissionId', 'digest', 'content', 'routing', 'projection'] as const;
				for (const change of changes) await rejectSupersededSend(change);

				async function rejectSupersededSend(change: (typeof changes)[number]) {
					const key = `superseded-${change}`;
					await sendMessage(user, message(key), room, options);
					const original = await messages.findOneById(key);
					const content = original?.content;
					const admission = await pending.findOneById(key);
					ok(original && content && admission);
					mock.method(
						federationSDK,
						'admitEncryptedEvent',
						async () => {
							if (change === 'admissionId' || change === 'digest') {
								await pending.removeAdmission(key, admission.admissionId);
								await pending.insertOne({ ...admission, [change]: 'new' });
							} else if (change === 'projection') {
								await client.withSession((session) =>
									messages.setPendingMatrixEnvelope(
										original,
										{
											version: 1,
											sender,
											eventId: '$new',
											originServerTs: 1,
										},
										{ session },
									),
								);
							} else {
								await messages.removeById(key);
								await messages.insertOne({
									...original,
									...(change === 'routing' ? { tmid: 'new' } : { content: { ...content, ciphertext: 'new' } }),
								});
							}
							throw new MatrixError('M_FORBIDDEN', 'Stale denial');
						},
						{ times: 1 },
					);
					await rejects(commitLocalMatrixMessage(key), { message: 'Stale denial' });
					const retained = await messages.findOneById(key);
					ok(retained);
					if (change === 'admissionId' || change === 'digest') {
						expect((await pending.findOneById(key))?.[change]).to.equal('new');
					} else if (change === 'projection') {
						expect(retained.federation?.eventId).to.equal('$new');
					} else {
						expect(change === 'routing' ? retained.tmid : retained.content?.ciphertext).to.equal('new');
					}
				}

				const rejected = new EventRejectedError({ rejectReason: 'Rejected by room policy' } as PersistentEventBase);
				rejected.name = 'RenamedRejection';
				for (const [index, denial] of [
					new MatrixError('M_FORBIDDEN', 'New policy text'),
					new MatrixError('M_INACTIVE_DEVICE', 'Device retired'),
					new MatrixError('M_STALE_REVISION', 'Revision expired'),
					new MatrixError('M_INVALID_SENDER', 'Sender changed'),
					new MatrixError('M_RECEIPT_CONFLICT', 'Another digest committed'),
					rejected,
				].entries()) {
					const key = `denial-${index}`;
					await sendMessage(user, message(key), room, options);
					mock.method(
						federationSDK,
						'admitEncryptedEvent',
						async () => {
							throw denial;
						},
						{ times: 1 },
					);
					await rejects(commitLocalMatrixMessage(key), { message: denial.message });
					expect(await pending.findOneById(key)).to.equal(null);
					expect(await messages.findOneById(key)).to.equal(null);
				}
				await sendMessage(user, message('conflict'), room, options);
				mock.method(
					federationSDK,
					'getEncryptedEventReceipt',
					async () => {
						throw new MatrixError('M_RECEIPT_CONFLICT', 'Previously committed another message');
					},
					{ times: 1 },
				);
				await rejects(commitLocalMatrixMessage('conflict'), { message: 'Previously committed another message' });
				expect(await pending.findOneById('conflict')).to.equal(null);

				await sendMessage(user, message('permission'), room, options);
				canSend = false;
				const remove = messages.removePendingMatrixMessage.bind(messages);
				mock.method(
					messages,
					'removePendingMatrixMessage',
					async (...args: Parameters<typeof remove>) => {
						await remove(...args);
						throw new Error('Interrupted cleanup');
					},
					{ times: 1 },
				);
				await rejects(commitLocalMatrixMessage('permission'), { message: 'Interrupted cleanup' });
				ok(await pending.findOneById('permission'));
				expect((await messages.findOneById('permission'))?.content).to.deep.equal(message('permission').content);
				await pending.updateOne({ _id: 'permission' }, { $set: { nextAttempt: new Date(0) } });
				await recoverLocalMatrixMessages();
				expect(await pending.findOneById('permission')).to.equal(null);
				expect(await messages.findOneById('permission')).to.equal(null);
				expect(await messages.trashFindOneById('permission')).to.equal(null);
				expect(failures).to.deep.equal(['Message_not_sent_try_again']);
			}

			if (worker === 'threads') return exerciseThreadReplies();

			async function exerciseThreadReplies() {
				mock.module('../../../../server/lib/callbacks', { exports: { callbacks: { runAsync: mock.fn() } } });
				mock.module('../../../../server/hooks/messages/notifyUsersOnMessage', {
					exports: {
						updateThreadUsersSubscriptions: mock.fn(),
						getMentions: () => ({ mentionIds: [] }),
						getUserIdsFromHighlights: () => [],
					},
				});
				mock.module('../../../../server/hooks/messages/sendNotificationsOnMessage', { exports: { sendMessageNotifications: mock.fn() } });
				const root: IMessage = await sendMessage(user, message('thread-root'), room, options);
				const eventId = root.federation?.eventId;
				ok(eventId);
				const relation = { 'rel_type': 'm.thread', 'event_id': eventId, 'is_falling_back': true, 'm.in_reply_to': { event_id: eventId } };
				const reply = (id = 'reply') => ({
					...message(id),
					tmid: root._id,
					tshow: true,
					content: { ...message(id).content, 'm.relates_to': relation },
				});
				const saved: IMessage = await sendMessage(user, reply(), room, options);
				const target = saved.federation?.eventId;
				ok(target);
				expect(await sendMessage(user, reply(), room, options)).to.include({ _id: saved._id, tmid: root._id, tshow: true });
				await expect(sendMessage(user, { ...reply(), tshow: false }, room, options)).to.be.rejectedWith(ClientSafeError);
				const edit = {
					...message('edit-reply'),
					content: { ...message('edit-reply').content, 'm.relates_to': { rel_type: 'm.replace', event_id: target } },
				};
				const edited = await sendMessage(user, edit, room, options);
				expect(edited).to.include({ _id: saved._id, tmid: root._id, tshow: true, msg: '' });
				expect(edited.federation.eventId).to.equal(target);
				expect(edited.content).to.deep.equal(reply().content);
				expect(edited.federation.replacement.content).to.deep.equal(edit.content);
				expect(await messages.findOneById('edit-reply')).to.equal(null);
				expect(foreground).to.deep.equal([root._id, saved._id]);
				expect(await messages.findOneById(root._id)).to.include({ tcount: 1 });
				expect(await messages.getThreadFollowsByThreadId(root._id)).to.deep.equal([user._id]);
				const delayed = await sendMessage(
					user,
					{
						...reply('delayed-reply'),
						tshow: false,
						content: { ...message('delayed-reply').content, 'm.relates_to': { ...relation, 'm.in_reply_to': { event_id: target } } },
					},
					room,
					options,
				);
				expect(delayed).not.to.have.property('tshow');
				expect(delayed.federation).to.equal(undefined);
				expect(await messages.findOneById(root._id)).to.include({ tcount: 1 });
				await pending.updateOne({ _id: delayed._id }, { $set: { nextAttempt: new Date(0) } });
				await recoverLocalMatrixMessages();
				expect((await messages.findOneById(delayed._id))?.federation?.eventId).to.be.a('string');
				expect(await messages.findOneById(root._id)).to.include({ tcount: 2 });
				const race = await sendMessage(user, reply('racing-reply'), room, options);
				expect(await pending.findOneById(race._id)).to.equal(null);
				expect(await messages.findOneById(root._id)).to.deep.include({ tcount: 3, tlm: race.ts });
				expect(foreground).to.deep.equal([root._id, saved._id, race._id]);

				const incoming = {
					...reply('incoming'),
					federation: { version: 1, sender: '@bob:remote', eventId: '$remote', originServerTs: Date.now() },
					content: { ...message('incoming').content, 'm.relates_to': { ...relation, 'm.in_reply_to': { event_id: target } } },
				};
				const bob = { _id: 'bob', username: '@bob:remote', federated: true };
				await sendMessage(bob, incoming, room);
				expect(await messages.findOneById(incoming._id)).to.include({ tmid: root._id, msg: '' });
				expect(await messages.findOneById(root._id)).to.include({ tcount: 4 });

				const uploads = new UploadsRaw(db);
				const mediaId = randomUUID().replaceAll('-', '');
				const expiresAt = new Date(Date.now() + 60_000);
				await uploads.insertOne({
					_id: 'file',
					userId: user._id,
					rid: room._id,
					complete: true,
					type: 'application/octet-stream',
					name: `${mediaId}.bin`,
					size: 20,
					expiresAt,
					federation: { encrypted: true, serverName: server, mrid, mediaId, mxcUri: `mxc://${server}/${mediaId}` },
				});
				const mediaOptions = { ...options, matrixMediaId: mediaId };
				await expect(sendMessage(user, { ...reply('unsafe'), msg: 'clear filename' }, room, mediaOptions)).to.be.rejectedWith(
					ClientSafeError,
				);
				allowed = false;
				await expect(sendMessage(user, reply('media'), room, mediaOptions)).to.be.rejectedWith(ClientSafeError);
				expect(await messages.findOneById('media')).to.equal(null);
				expect(await messages.findOneById(root._id)).to.include({ tcount: 4 });
				const released = await uploads.findOneById('file');
				expect(released?.expiresAt).to.deep.equal(expiresAt);
				expect(released).not.to.have.property('message_id');
				expect(await uploads.findByFederationMediaIdAndServerName(mediaId, server)).to.equal(null);
				allowed = true;
				const conflict = (expected = revision) =>
					Object.assign(new Error('Invalid or stale Matrix key response'), {
						code: 'M_MATRIX_DIRECTORY_CONFLICT',
						revision: expected,
					});
				for (const [failure, calls] of [
					[conflict(), 2],
					[conflict('other'), 1],
					[new Error('Invalid or stale Matrix key response'), 1],
				] as const) {
					const lookup = mock.method(federationSDK.e2ee, 'revision', async () => {
						throw failure;
					});
					try {
						await rejects(sendMessage(user, reply('media'), room, mediaOptions), failure);
						expect(lookup.mock.callCount()).to.equal(calls);
					} finally {
						lookup.mock.restore();
					}
				}
				const revoked = mock.method(federationSDK.e2ee, 'status', async () => 'revoked' as const);
				revoked.mock.mockImplementationOnce(async () => 'active' as const);
				mock.method(
					federationSDK.e2ee,
					'revision',
					async () => {
						throw conflict();
					},
					{ times: 1 },
				);
				try {
					await expect(sendMessage(user, reply('media'), room, mediaOptions)).to.be.rejectedWith(ClientSafeError);
				} finally {
					revoked.mock.restore();
				}
				const changed = mock.method(federationSDK.e2ee, 'revision', async () => 'different');
				changed.mock.mockImplementationOnce(async () => {
					throw conflict();
				});
				try {
					await expect(sendMessage(user, reply('media'), room, mediaOptions)).to.be.rejectedWith(ClientSafeError);
				} finally {
					changed.mock.restore();
				}
				expect(await messages.findOneById('media')).to.equal(null);
				expect(await pending.findOneById('media')).to.equal(null);
				expect(await uploads.findOneById('file')).not.to.have.property('message_id');

				mock.method(
					federationSDK.e2ee,
					'revision',
					async () => {
						throw conflict();
					},
					{ times: 1 },
				);
				const media = await sendMessage(user, reply('media'), room, mediaOptions);
				expect(media).to.include({ tmid: root._id, msg: '' });
				expect(JSON.stringify(media)).not.to.include(mediaId);
				expect((await uploads.findOneById('file'))?.message_id).to.equal(media._id);
				expect(await messages.findOneById(root._id)).to.include({ tcount: 5 });
			}

			if (worker === 'edits') return exerciseEdits();

			async function exerciseEdits() {
				const original: IMessage = await sendMessage(user, message('normal'), room, options);
				const target = original.federation?.eventId;
				ok(target && original.content?.algorithm === algorithm);
				const edit = (id: string, eventId = target) => ({
					_id: id,
					t: 'e2e',
					content: { ...message(id).content, 'm.relates_to': { rel_type: 'm.replace', event_id: eventId } },
				});
				const events = db.collection<{ _id: string }>('rocketchat_federation_events');
				const edits = { 'event.type': 'm.room.encrypted', 'event.content.ciphertext': { $ne: 'encrypted-normal' } };
				const offline = mock.method(federationSDK.e2ee, 'revision', async () => {
					throw Object.assign(new Error('remote device service connection refused'), { code: 'M_MATRIX_DIRECTORY_UNAVAILABLE' });
				});
				try {
					for (const draft of [message('offline-send'), edit('offline-edit')]) {
						await expect(sendMessage(user, draft, room, options))
							.to.be.rejectedWith(ClientSafeError)
							.and.eventually.have.property('error', 'error-matrix-directory-unavailable');
						expect(await messages.findOneById(draft._id)).to.equal(null);
						expect(await pending.findOneById(draft._id)).to.equal(null);
					}
				} finally {
					offline.mock.restore();
				}
				const result = await sendMessage(user, edit('revision'), room, options);
				expect(result).to.include({ _id: original._id, msg: '' });
				expect(result.content).to.deep.equal(original.content);
				expect(result.ts).to.deep.equal(original.ts);
				expect(result.federation.eventId).to.equal(target);
				expect(result.federation.replacement.content).to.deep.equal(edit('revision').content);
				expect(await messages.findOneById('revision')).to.equal(null);
				expect(await pending.findOneById('revision')).to.equal(null);
				expect(foreground).to.deep.equal(['normal']);
				const replay = await sendMessage(user, { ...edit('revision'), ts: new Date(0) }, room, { ...options, matrixAudience: 'stale' });
				expect(replay.federation).to.deep.equal(result.federation);
				await expect(sendMessage(user, { ...edit('other'), _id: 'revision' }, room, options)).to.be.rejectedWith(ClientSafeError);
				for (const draft of [edit('normal'), edit('nested', result.federation.replacement.eventId), edit('unknown', '$unknown')]) {
					await expect(sendMessage(user, draft, room, options)).to.be.rejectedWith(ClientSafeError);
				}
				await expect(sendMessage({ ...user, _id: 'another' }, edit('other-user'), room, options)).to.be.rejectedWith(ClientSafeError);
				await expect(sendMessage(user, edit('other-room'), { ...room, _id: 'another' }, options)).to.be.rejectedWith(ClientSafeError);
				await expect(sendMessage(user, edit('media'), room, { ...options, matrixMediaId: '4'.repeat(32) })).to.be.rejectedWith(
					ClientSafeError,
				);
				const uploads = new UploadsRaw(db);
				await uploads.insertOne({
					_id: 'attached',
					userId: user._id,
					rid: room._id,
					message_id: original._id,
					complete: true,
					type: 'application/octet-stream',
					name: 'attachment.bin',
					size: 20,
					federation: { encrypted: true, serverName: server, mrid, mediaId: '4'.repeat(32), mxcUri: `mxc://${server}/${'4'.repeat(32)}` },
				});
				await expect(sendMessage(user, edit('attached'), room, options)).to.be.rejectedWith(ClientSafeError);
				await uploads.removeById('attached');
				await expect(sendMessage(user, edit('stale'), room, { ...options, matrixAudience: 'stale' })).to.be.rejectedWith(ClientSafeError);
				policy.Message_AllowEditing = false;
				await expect(sendMessage(user, edit('disabled'), room, options)).to.be.rejectedWith(ClientSafeError);
				grants.add('edit-message');
				await expect(sendMessage({ ...user, username: 'bob' }, edit('other-sender'), room, options)).to.be.rejectedWith(ClientSafeError);
				const saved = await messages.findOneById('normal');
				ok(saved);
				await messages.updateOne({ _id: 'normal' }, { $set: { ts: new Date(0) } });
				policy.Message_AllowEditing_BlockEditInMinutes = 1;
				await expect(sendMessage(user, edit('too-late'), room, options)).to.be.rejectedWith(ClientSafeError);
				policy.Message_AllowEditing_BlockEditInMinutes = 0;
				await messages.updateOne({ _id: 'normal' }, { $set: { ts: saved.ts } });
				for (const change of [
					{ _hidden: true },
					{ t: 'rm' },
					{ content: { ...original.content, 'm.relates_to': { rel_type: 'm.reference' } } },
				] as const) {
					await messages.updateOne({ _id: 'normal' }, { $set: { _hidden: false, t: 'e2e', content: original.content, ...change } });
					await expect(sendMessage(user, edit('invalid'), room, options)).to.be.rejectedWith(ClientSafeError);
				}
				await messages.updateOne({ _id: 'normal' }, { $set: { t: 'e2e', content: original.content }, $unset: { _hidden: 1 } });
				const blocked = { collMod: 'rocketchat_federation_events', validator: { 'event.type': { $ne: 'm.room.encrypted' } } };
				await db.command(blocked);
				for (const id of ['delayed', 'revoked']) {
					await expect(sendMessage(user, edit(id), room, options))
						.to.be.rejectedWith(ClientSafeError)
						.and.eventually.have.property('error', 'error-matrix-edit-unconfirmed');
					expect(await messages.findOneById(id)).to.equal(null);
					expect((await pending.findOneById(id))?.edit?.content).to.deep.equal(edit(id).content);
				}
				await expect(sendMessage(user, { ...edit('changed'), _id: 'delayed' }, room, options)).to.be.rejectedWith(ClientSafeError);
				expect((await messages.findOneById('normal'))?.federation).to.deep.equal(result.federation);
				await db.command({ collMod: blocked.collMod, validator: {} });
				grants.clear();
				await pending.updateOne({ _id: 'revoked' }, { $set: { nextAttempt: new Date(0) } });
				await recoverLocalMatrixMessages();
				expect(await pending.findOneById('revoked')).to.equal(null);
				expect((await messages.findOneById(original._id))?.federation).to.deep.equal(result.federation);
				policy.Message_AllowEditing = true;
				await pending.updateOne({ _id: 'delayed' }, { $set: { nextAttempt: new Date(0) } });
				await recoverLocalMatrixMessages();
				expect(await pending.findOneById('delayed')).to.equal(null);
				expect((await messages.findOneById('normal'))?.federation?.replacement?.content).to.deep.equal(edit('delayed').content);
				expect(await events.countDocuments(edits)).to.equal(2);
				interruptPublication = 'normal';
				await expect(sendMessage(user, edit('unpublished'), room, options))
					.to.be.rejectedWith(ClientSafeError)
					.and.eventually.have.property('error', 'error-matrix-edit-unconfirmed');
				const recovered = await sendMessage(user, edit('unpublished'), room, options);
				expect(recovered.federation.replacement.content).to.deep.equal(edit('unpublished').content);
				ok(await pending.findOneById('unpublished'));
				await users.unsetOneLoginToken(user._id, 'login');
				await pending.updateOne({ _id: 'unpublished' }, { $set: { nextAttempt: new Date(0) } });
				await recoverLocalMatrixMessages();
				expect(await pending.findOneById('unpublished')).to.equal(null);
				expect(published.map(({ _id, federation }) => [_id, federation?.replacement?.content.ciphertext])).to.deep.equal([
					['normal', 'encrypted-revision'],
					['normal', 'encrypted-delayed'],
					['normal', 'encrypted-unpublished'],
				]);
				expect(await events.countDocuments(edits)).to.equal(3);
				expect(foreground).to.deep.equal(['normal']);
			}

			if (worker === 'insert') {
				enabled = false;
				await expect(sendMessage(user, message('disabled'), room, options)).to.be.rejectedWith(ClientSafeError);
				enabled = true;
				licensed = false;
				await expect(sendMessage(user, message('unlicensed'), room, options)).to.be.rejectedWith(ClientSafeError);
				licensed = true;
				expect(await messages.findOneById('disabled')).to.equal(null);
				expect(await messages.findOneById('unlicensed')).to.equal(null);
				await db.command({ collMod: pending.getCollectionName(), validator: { _id: { $ne: 'abort' } } });
				await expect(sendMessage(user, message('abort'), room, options)).to.be.rejectedWith(/validation/i);
				expect(await messages.findOneById('abort')).to.equal(null);
				await expect(sendMessage(user, message('upsert'), room, { ...options, upsert: true })).to.be.rejectedWith(ClientSafeError);
				expect(await messages.findOneById('upsert')).to.equal(null);
				await sendMessage(user, message('unsent'), room, options);
				await sendMessage(user, message('one'), room, options);
			}
			if (worker === 'admit') {
				client.on('commandStarted', ({ command }) => {
					if (command.startTransaction && command.find === pending.getCollectionName()) process.kill(process.pid, 'SIGKILL');
				});
				const saved = await messages.findOneById('one');
				ok(saved, 'Missing RC message after restart');
				await service.sendMessage(saved, room, user);
			}
			if (worker !== 'recover') throw new Error('Worker did not stop at expected boundary');
			for (const id of ['banned', 'denied', 'edited', 'deleted', 'race', 'retired']) await sendMessage(user, message(id), room, options);
			const read = pending.findOneById.bind(pending);
			const paused = Promise.withResolvers<void>();
			const release = Promise.withResolvers<void>();
			mock.method(
				pending,
				'findOneById',
				async () => {
					const sidecar = await read('race');
					paused.resolve();
					await release.promise;
					return sidecar;
				},
				{ times: 1 },
			);
			const late = commitLocalMatrixMessage('race');
			await paused.promise;
			const first = await commitLocalMatrixMessage('race');
			const race = await read('race');
			ok(race);
			await pending.removeAdmission('race', race.admissionId);
			release.resolve();
			const second = await late;
			expect(first).to.deep.equal(second);
			expect((await messages.findOneById('race'))?.federation).to.deep.equal(first);
			const normal = await sendMessage(user, message('normal'), room, options);
			expect(normal.federation?.eventId).to.be.a('string');
			expect(await pending.findOneById('normal')).to.equal(null);
			const blocked = { collMod: 'rocketchat_federation_events', validator: { 'event.type': { $ne: 'm.room.encrypted' } } };
			await db.command(blocked);
			const backlog = await sendMessage(user, message('backlog'), room, options);
			expect(backlog).to.include({ _id: 'backlog', e2e: 'pending' });
			expect(backlog.federation).to.equal(undefined);
			expect((await sendMessage(user, message('backlog'), room, options))._id).to.equal(backlog._id);
			await db.command({ collMod: blocked.collMod, validator: {} });
			await pending.updateOne({ _id: 'backlog' }, { $set: { nextAttempt: new Date(0) } });
			await recoverLocalMatrixMessages();
			const committed = await messages.findOneById('backlog');
			ok(committed?.federation?.eventId);
			ok(await pending.findOneById('backlog'), 'Publish failure must remain recoverable');
			await pending.updateOne({ _id: 'backlog' }, { $set: { nextAttempt: new Date(0) } });
			await recoverLocalMatrixMessages();
			expect(published.map(({ _id }) => _id)).to.deep.equal(['backlog']);
			expect(await pending.findOneById('backlog')).to.equal(null);
			expect((await sendMessage(user, message('backlog'), room, options)).federation).to.deep.equal(committed.federation);
			expect(foreground).to.deep.equal(['normal']);
			subscribed = false;
			await expect(commitLocalMatrixMessage('banned')).to.be.rejectedWith('subscription unavailable');
			subscribed = true;
			allowed = false;
			await expect(commitLocalMatrixMessage('denied')).to.be.rejectedWith('access revoked');
			await expect(sendMessage(user, message('rejected'), room, options)).to.be.rejectedWith(ClientSafeError);
			expect(await pending.findOneById('rejected')).to.equal(null);
			allowed = true;
			await messages.updateOne({ _id: 'edited' }, { $set: { msg: 'later edit' } });
			await messages.removeById('deleted');
			for (const id of ['edited', 'deleted']) await expect(commitLocalMatrixMessage(id)).to.be.rejectedWith('no longer available');
			expect((await messages.findOneById('edited'))?.msg).to.equal('later edit');
			await pending.updateMany({ _id: { $in: ['unsent', 'one'] } }, { $set: { nextAttempt: new Date(0) } });
			enabled = false;
			await recoverLocalMatrixMessages();
			expect(await pending.findOneById('unsent')).not.to.equal(null);
			enabled = true;
			await users.unsetOneLoginToken(user._id, 'login');
			await Promise.all([recoverLocalMatrixMessages(), recoverLocalMatrixMessages()]);
			const envelope = await commitLocalMatrixMessage('one');
			expect(envelope.eventId).to.equal((await messages.findOneById('one'))?.federation?.eventId);
			expect(published.map(({ _id, federation }) => [_id, federation])).to.deep.equal([
				['backlog', committed.federation],
				['one', envelope],
			]);
			expect(failures).to.deep.equal(['Message_not_sent_try_again']);
			await users.addLoginToken(user._id, { hashedToken: 'login', when: new Date() });
			await federationSDK.e2ee.retire(sender, deviceId);
			await pending.updateOne({ _id: 'retired' }, { $set: { nextAttempt: new Date(0) } });
			await recoverLocalMatrixMessages();
			expect(await pending.findOneById('retired')).to.equal(null);
			expect(await messages.findOneById('retired')).to.equal(null);
		});
	});
