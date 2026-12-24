import { deepEqual, equal, ok, rejects } from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage } from '@rocket.chat/core-typings';
import { MessagesRaw } from '@rocket.chat/models';
import { mockModel } from '@rocket.chat/models/testing';
import { MongoClient } from 'mongodb';

import type { refreshMatrixReplacement } from './matrixReplacement';

const sender = '@alice:remote';
const algorithm = 'm.megolm.v1.aes-sha2';
const roomId = '!room:remote';
const original = {
	_id: 'rc-message',
	rid: 'room',
	ts: new Date(100),
	_updatedAt: new Date(100),
	t: 'e2e',
	msg: '',
	e2e: 'pending',
	u: { _id: 'alice', username: sender },
	content: { algorithm, session_id: 'original', ciphertext: 'encrypted-original' },
	federation: { version: 1, sender, eventId: '$original', originServerTs: 100 },
} satisfies IMessage;

type Replacement = NonNullable<IMessage['federation']>['replacement'];
function revision(eventId: string, originServerTs: number) {
	return {
		eventId,
		originServerTs,
		sender,
		content: {
			algorithm,
			'session_id': eventId,
			'ciphertext': `encrypted-${eventId}`,
			'm.relates_to': { rel_type: 'm.replace', event_id: '$original' },
		},
	} satisfies Replacement;
}

if (process.env.RUN_MONGO_TESTS === '1')
	describe('Matrix replacement projection', () => {
		const uri = process.env.MONGO_URL;
		ok(uri, 'MONGO_URL is required');
		const client = new MongoClient(uri);
		const db = client.db(`rc_edits_${randomUUID()}`);
		const messages = new MessagesRaw(db);
		const first = revision('$first', 200);
		const last = revision('$last', 300);
		const published: IMessage[] = [];
		let latest: () => Promise<Replacement>;
		let refresh: typeof refreshMatrixReplacement;

		before(async () => {
			await client.connect();
			mockModel('Messages', messages);
			mockModel('Rooms', {
				findOneById: async () => ({
					t: 'p',
					federated: true,
					federation: { version: 1, origin: 'remote', mrid: roomId, encryption: { algorithm } },
				}),
			});
			mock.module('@rocket.chat/core-services', { exports: { ClientSafeError } });
			mock.module('@rocket.chat/federation-matrix', {
				exports: {
					federationSDK: {
						getLatestEncryptedReplacement: async (...args: string[]) => {
							deepEqual(args, [roomId, original.federation.eventId, sender]);
							return latest();
						},
					},
				},
			});
			mock.module('../notifyListener', {
				exports: {
					notifyOnMessageChange: async ({ id, data }: { id: string; data: IMessage }) => {
						equal(id, original._id);
						published.push(data);
					},
				},
			});
			// Isolate the Matrix graph and Meteor notification service before loading the projection.
			({ refreshMatrixReplacement: refresh } = await import('./matrixReplacement'));
		});

		beforeEach(async () => {
			await messages.removeByRoomId(original.rid);
			await messages.insertOne({ ...original });
			published.length = 0;
			latest = async () => first;
		});

		after(async () => {
			mock.restoreAll();
			await db.dropDatabase();
			await client.close();
		});

		it('survives stale deliveries, duplicate edits, reload and redaction back to the original', async () => {
			await Promise.all([refresh(original), refresh(original)]);
			latest = async () => last;
			await refresh(original);
			const reload = await messages.findOneById(original._id);
			ok(reload);
			deepEqual(reload.federation?.replacement, last);
			deepEqual(await refresh(original), reload);
			latest = async () => first;
			await refresh(reload);
			latest = async () => undefined;
			await refresh(original);
			deepEqual(
				published.map(({ federation }) => [federation?.replacementRevision, federation?.replacement?.eventId]),
				[
					[1, '$first'],
					[2, '$last'],
					[3, '$first'],
					[4, undefined],
				],
			);
			const restored = await messages.findOneById(original._id);
			ok(restored);
			deepEqual(restored.federation, { ...original.federation, replacementRevision: 4 });
			for (const row of published) {
				deepEqual(row.content, original.content);
				deepEqual(row.ts, original.ts);
				deepEqual(row.u, original.u);
				equal(row.federation?.eventId, original.federation.eventId);
				equal('editedAt' in row, false);
				equal(row.msg, '');
			}
		});

		it('does not let a paused reader overwrite a newer projection', async () => {
			const paused = Promise.withResolvers<void>();
			const resumed = Promise.withResolvers<Replacement>();
			latest = () => {
				paused.resolve();
				return resumed.promise;
			};
			const stale = refresh(original);
			await paused.promise;
			latest = async () => last;
			await refresh(original);
			resumed.resolve(first);
			deepEqual((await stale).federation?.replacement, last);
			deepEqual(
				published.map(({ federation }) => federation?.replacement),
				[last],
			);
		});

		it('rechecks a redaction that arrived before the first edit was written', async () => {
			const paused = Promise.withResolvers<void>();
			const resumed = Promise.withResolvers<Replacement>();
			latest = () => {
				paused.resolve();
				return resumed.promise;
			};
			const stale = refresh(original);
			await paused.promise;
			latest = async () => undefined;
			await refresh(original);
			resumed.resolve(first);
			await stale;
			const restored = await messages.findOneById(original._id);
			ok(restored);
			equal(restored.federation?.replacement, undefined);
			equal(
				published.some(({ federation }) => federation?.replacement),
				false,
			);
		});

		it('removes the edit ciphertext from a deletion marker and rejects subsequent refreshes', async () => {
			const edited = await refresh(original);
			await messages.setAsDeletedByIdAndUser(original._id, original.u, true);
			const deleted = await messages.findOneById(original._id);
			ok(deleted);
			equal(deleted.t, 'rm');
			equal(deleted.content, undefined);
			equal(deleted.federation?.replacement, undefined);
			await rejects(refresh(edited), ClientSafeError);
			deepEqual(published, [edited]);
		});

		it('does not publish an edit after deletion during the final graph check', async () => {
			latest = async () => {
				latest = async () => {
					await messages.setAsDeletedByIdsAndUser([original._id], original.u);
					return first;
				};
				return first;
			};
			await rejects(refresh(original), ClientSafeError);
			const deleted = await messages.findOneById(original._id);
			ok(deleted);
			equal(deleted.federation?.replacement, undefined);
			deepEqual(published, []);
		});

		it('does not recreate a removed target during resolution', async () => {
			latest = async () => {
				await messages.removeByRoomId(original.rid);
				return first;
			};
			await rejects(refresh(original), ClientSafeError);
			equal(await messages.findOneById(original._id), null);
			deepEqual(published, []);
		});
	});
