import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { chromium, firefox, webkit } from 'playwright';
import { build } from 'vite';

import { directory, offlineMailbox } from './directory.mjs';

const source = process.env.MATRIX_SOURCE || resolve(import.meta.dirname, '../src');
const input = resolve(source, 'MatrixRecovery.ts');
const user = '@owner:rc1';

// Only the directory and ciphertext mailbox survive the loss of all browser contexts.
function transport(pageSize = 1) {
	const relay = directory({ failFirstSend: false });
	let offline = offlineMailbox();
	const sessions = new Map();
	let interrupt = true;
	let interrupted;
	let targeted;
	let unexpected;
	let vault;
	let writes = 0;
	let pages = 0;
	let revision = 0;
	const stages = new Map();
	const faults = new Map();
	const pairs = () =>
		[...sessions]
			.map(([id, { room, earlier }]) => {
				const proof = earlier?.session_data.proof;
				return proof ? [room, id, proof.iv, proof.ciphertext] : [room, id];
			})
			.sort(([r, s], [t, u]) => {
				if (r !== t) return r < t ? -1 : 1;
				if (s === u) return 0;
				return s < u ? -1 : 1;
			});
	const status = () => ({
		version: vault.backup.version,
		etag: String(revision),
		count: sessions.size,
		digest: createHash('sha256').update(JSON.stringify(pairs())).digest('hex'),
	});
	const put = (set, rooms) => {
		let changed = false;
		for (const [room, { sessions: batch }] of Object.entries(rooms)) {
			for (const [session, key] of Object.entries(batch)) {
				assert(!JSON.stringify(key).includes('session_key'));
				assert(!JSON.stringify(key).includes(user));
				const prior = set.get(session);
				const candidates = [prior?.key, prior?.earlier, key]
					.filter(Boolean)
					.sort(
						(a, b) =>
							Number(b.is_verified) - Number(a.is_verified) ||
							a.first_message_index - b.first_message_index ||
							a.forwarded_count - b.forwarded_count,
					);
				const winner = candidates[0];
				const earlier = candidates.find((candidate) => candidate.first_message_index < winner.first_message_index);
				if (prior?.key !== winner || prior?.earlier !== earlier) {
					set.set(session, { room, key: winner, earlier });
					changed = true;
				}
			}
		}
		return changed;
	};
	const page = (set, after) => {
		if (!set.size) return { rooms: {} };
		const offset = Number(after ?? 0);
		const rooms = {};
		let earlier;
		let i = 0;
		for (const [session, { room, key, earlier: extra }] of set) {
			if (i++ < offset) continue;
			(rooms[room] ??= { sessions: {} }).sessions[session] = key;
			if (extra) {
				earlier ??= {};
				(earlier[room] ??= { sessions: {} }).sessions[session] = extra;
			}
			if (i === offset + pageSize) break;
		}
		return { rooms, ...(earlier && { earlier }), ...(i < set.size && { next: String(i) }) };
	};
	const response = (op, result) => {
		const fault = faults.get(op);
		faults.delete(op);
		return fault ? fault(structuredClone(result)) : result;
	};
	const transaction = (id, op, body) => {
		const stage = stages.get(body.version);
		if (op === 'commitRotation' && vault.backup.version === body.version) return { version: body.version };
		assert(stage && stage.id === id);
		const { data } = stage;
		if (op === 'stageKeys' && put(data, body.rooms)) stage.rev++;
		const receipt = { count: data.size, etag: String(stage.rev) };
		if (op === 'readStage') return response(op, { ...page(data, body.after), ...receipt });
		if (op === 'stageKeys') return response(op, receipt);
		response('beforeCommit', {});
		assert.equal(stage.body.previousVersion, vault.backup.version);
		assert.equal(stage.body.previousEtag, status().etag);
		const { dehydrated_device, ...activation } = body;
		assert.deepEqual(activation, { version: stage.body.backup.version, ...receipt });
		if (stage.body.accountData['org.matrix.msc3814']) offline.request('putDehydratedDevice', dehydrated_device, vault.backup.version);
		for (const [session, { room, key }] of sessions) {
			const next = data.get(session);
			assert(next?.room === room && next.key.first_message_index <= key.first_message_index);
		}
		vault = { accountData: stage.body.accountData, backup: stage.body.backup };
		interrupted = undefined;
		sessions.clear();
		for (const [session, item] of data) sessions.set(session, item);
		stages.clear();
		revision++;
		return response(op, { version: body.version });
	};
	const keys = (id = 'PRIMARY') => relay.request(user, id, 'devices', {}).keys;
	return {
		keys,
		sessions,
		stages,
		once(op, fault) {
			faults.set(op, fault);
		},
		changeSnapshot() {
			revision++;
		},
		get targeted() {
			return targeted;
		},
		respondWith(rooms) {
			unexpected = rooms;
		},
		interruptUpload() {
			interrupt = true;
		},
		get offline() {
			return offline;
		},
		clearVault() {
			offline = offlineMailbox();
			vault = undefined;
			sessions.clear();
			stages.clear();
		},
		get vault() {
			return vault;
		},
		get writes() {
			return writes;
		},
		get pages() {
			return pages;
		},
		request(id, op, body) {
			switch (op) {
				case 'setupRecovery':
					assert(!vault);
					vault = body;
					return response(op, {});
				case 'backupStatus':
					assert.equal(body.version, vault.backup.version);
					return response(op, status());
				case 'beginRotation': {
					assert.equal(body.previousVersion, vault.backup.version);
					assert.equal(body.previousEtag, status().etag);
					const { version } = body.backup;
					assert.notEqual(version, vault.backup.version);
					assert(body.backup.auth_data.public_key !== vault.backup.auth_data.public_key);
					assert(body.accountData['m.secret_storage.default_key'].key !== vault.accountData['m.secret_storage.default_key'].key);
					assert(Object.hasOwn(body.backup.auth_data.signatures[user], `ed25519:${id}`));
					if (!stages.has(version)) stages.set(version, { id, body, data: new Map(), rev: 0 });
					const stage = stages.get(version);
					assert(stage.id === id && JSON.stringify(stage.body) === JSON.stringify(body));
					return response(op, { version });
				}
				case 'stageKeys':
				case 'readStage':
				case 'commitRotation':
					return transaction(id, op, body);
				case 'cancelRotation':
					if (stages.get(body.version)?.id === id) stages.delete(body.version);
					return {};
				case 'getRecovery':
					return response(op, vault ?? {});
				case 'getDehydratedDevice':
				case 'dehydratedEvents':
				case 'putDehydratedDevice':
					response(`before:${op}`, {});
					return response(op, offline.request(op, body, vault.backup.version));
				case 'backupKeys': {
					writes++;
					assert.equal(body.version, vault.backup.version);
					if (interrupt) {
						interrupt = false;
						interrupted = body.rooms;
						throw new Error('Interrupted backup');
					}
					if (interrupted) {
						assert.deepEqual(Object.keys(body.rooms), Object.keys(interrupted));
						interrupted = undefined;
					}
					if (put(sessions, body.rooms)) revision++;
					return { count: sessions.size, etag: String(revision) };
				}
				case 'restoreKeys': {
					assert.equal(body.version, vault.backup.version);
					pages++;
					return response(op, page(sessions, body.after));
				}
				case 'restoreSession': {
					assert.equal(body.version, vault.backup.version);
					targeted = body;
					if (unexpected) return { rooms: unexpected };
					const entry = sessions.get(body.sessionId);
					if (entry?.room !== body.roomId) return { rooms: {} };
					return page(new Map([[body.sessionId, entry]]));
				}
				default:
					return relay.request(user, id, op, body);
			}
		},
	};
}

async function browsers(t, server) {
	assert(existsSync(input), 'No Matrix recovery capability for Rust devices');
	const { output } = await build({
		configFile: false,
		root: import.meta.dirname,
		resolve: { dedupe: ['@matrix-org/matrix-sdk-crypto-wasm', '@noble/ed25519'] },
		base: './',
		logLevel: 'error',
		plugins: [
			{
				name: 'recovery-check',
				resolveId(id) {
					if (id === 'recovery-test') return `\0${id}`;
				},
				load(id) {
					if (id === '\0recovery-test')
						return `export * from '${input}';
					export { restoreIntent } from '${resolve(source, 'MatrixRestoreJournal.ts')}';
					export { OlmMachine, DeviceId, DeviceLists, UserId, CollectStrategy, KeysUploadRequest, EncryptionSettings, DecryptionSettings, RoomId,
						TrustRequirement, DecryptionErrorCode, MegolmDecryptionError, initAsync } from '@matrix-org/matrix-sdk-crypto-wasm';`;
				},
			},
		],
		build: {
			write: false,
			rolldownOptions: { input: 'recovery-test', preserveEntrySignatures: 'strict', output: { entryFileNames: 'recovery.js' } },
		},
	});
	const browser = await { chromium, firefox, webkit }[process.env.MATRIX_TEST_BROWSER ?? 'chromium'].launch();
	t.after(() => browser.close());
	return async (id) => {
		const page = await browser.newPage();
		await page.exposeFunction('relay', (op, body) => server.request(id, op, body));
		await page.route('**/*', (route) => {
			const { pathname, origin } = new URL(route.request().url());
			if (origin !== 'https://matrix.test') return route.abort();
			if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
			const file = output.find(({ fileName }) => `/${fileName}` === pathname);
			if (!file) return route.abort();
			return file.type === 'chunk'
				? route.fulfill({ contentType: 'text/javascript', body: file.code })
				: route.fulfill({ contentType: 'application/wasm', body: Buffer.from(file.source) });
		});
		await page.goto('https://matrix.test/');
		const load = async (reloading) =>
			page.evaluate(
				async ({ id, user, reloading }) => {
					const {
						OlmMachine,
						DeviceId,
						UserId,
						KeysUploadRequest,
						EncryptionSettings,
						DecryptionSettings,
						RoomId,
						TrustRequirement,
						DecryptionErrorCode,
						MegolmDecryptionError,
						initAsync,
						MatrixRecovery,
						restoreIntent,
					} = await import('/recovery.js');
					await initAsync();
					window.intent = () => restoreIntent(`rc-matrix:${JSON.stringify([user, id])}`);
					const start = async () => {
						const machine = await OlmMachine.initialize(new UserId(user), new DeviceId(id), id);
						window.machine = machine;
						window.recovery = new MatrixRecovery(machine, window.relay);
						for (const req of await machine.outgoingRequests()) {
							if (req instanceof KeysUploadRequest) {
								const result = await window.relay('upload', JSON.parse(req.body));
								await machine.markRequestAsSent(req.id, req.type, JSON.stringify(result));
							}
						}
					};
					await start();
					window.restart = () => {
						window.machine.close();
						return start();
					};
					window.signature = async (target) => {
						const device = await window.machine.getDevice(new UserId(user), new DeviceId(target));
						try {
							const req = await device.verify();
							return JSON.parse(req.body);
						} finally {
							device?.free();
						}
					};
					if (id === 'PRIMARY' && !reloading) {
						const bootstrap = await window.machine.bootstrapCrossSigning(false);
						await window.relay('signing', JSON.parse(bootstrap.uploadSigningKeysRequest.body));
						await window.relay('signatures', JSON.parse(bootstrap.uploadSignaturesRequest.body));
					}
					if (id === 'PRIMARY') {
						window.approve = async (target) => {
							const req = window.machine.queryKeysForUsers([new UserId(user)]);
							const { keys } = await window.relay('devices', {});
							await window.machine.markRequestAsSent(req.id, req.type, JSON.stringify(keys));
							await window.relay('signatures', await window.signature(target));
						};
					}
					window.encrypt = async (room, rotate = false) => {
						const roomId = new RoomId(room);
						if (rotate) await window.machine.invalidateGroupSession(roomId);
						await window.machine.shareRoomKey(roomId, [], new EncryptionSettings());
						const content = JSON.parse(
							await window.machine.encryptRoomEvent(roomId, 'm.room.message', JSON.stringify({ msgtype: 'm.text', body: room })),
						);
						return { type: 'm.room.encrypted', content, sender: user, event_id: `$${room}`, room_id: room, origin_server_ts: Date.now() };
					};
					const rawDecrypt = (event) =>
						window.machine.decryptRoomEvent(
							JSON.stringify(event),
							new RoomId(event.room_id),
							new DecryptionSettings(TrustRequirement.Untrusted),
						);
					window.missingKey = async (event) => {
						try {
							await rawDecrypt(event);
							return false;
						} catch (error) {
							return error instanceof MegolmDecryptionError && error.code === DecryptionErrorCode.MissingRoomKey;
						}
					};
					window.decrypt = async (event) => {
						const {
							room_id: room,
							content: { session_id: session },
						} = event;
						const decrypted = await rawDecrypt(event);
						const curve = decrypted.senderCurve25519Key;
						const ed = decrypted.senderClaimedEd25519Key;
						if (JSON.parse(decrypted.event).content.body !== room) throw new Error('Incorrect room history');
						if (
							window.recovery.verifiedSender(room, session, curve, ed) !== user ||
							window.recovery.verifiedSender(room, session, curve, 'different')
						) {
							throw new Error('Invalid historical sender binding');
						}
					};
				},
				{ id, user, reloading },
			);
		await load(false);
		page.reopen = async () => {
			await page.reload();
			await load(true);
		};
		return page;
	};
}

async function enrolled(t) {
	const server = transport();
	const open = await browsers(t, server);
	const primary = await open('PRIMARY');
	const first = await primary.evaluate(() => window.encrypt('!dm:rc1'));
	const second = await primary.evaluate(() => window.encrypt('!private:rc1'));
	const key = await primary.evaluate(() => window.recovery.setup());
	await primary.evaluate(() => window.recovery.backup());
	const add = async (id) => {
		const page = await open(id);
		await primary.evaluate((target) => window.approve(target), id);
		await page.evaluate(([secret, keys]) => window.recovery.recover(secret, keys), [key, server.keys()]);
		return page;
	};
	return { server, open, primary, first, second, key, add };
}

async function deliverOffline(page, server, rooms, previous) {
	const { device_id, device_keys, one_time_keys } = server.offline.current;
	const [otk] = Object.entries(one_time_keys);
	const { master_keys, self_signing_keys, device_keys: devices } = server.keys();
	const keys = { master_keys, self_signing_keys, device_keys: { [user]: { ...(previous && devices[user]), [device_id]: device_keys } } };
	const batch = await page.evaluate(
		async ({ user, device_id, keys, otk, rooms, previous }) => {
			const { OlmMachine, DeviceId, UserId, RoomId, EncryptionSettings, CollectStrategy } = await import('/recovery.js');
			const sender = '@sender:rc2';
			const peer = previous?.peer ?? (await OlmMachine.initialize(new UserId(sender), new DeviceId('SENDER')));
			try {
				const query = peer.queryKeysForUsers([new UserId(user)]);
				await peer.markRequestAsSent(query.id, query.type, JSON.stringify(keys));
				const claim = await peer.getMissingSessions([new UserId(user)]);
				await peer.markRequestAsSent(
					claim.id,
					claim.type,
					JSON.stringify({ one_time_keys: { [user]: { [device_id]: Object.fromEntries([otk]) } } }),
				);
				const batch = [];
				for (const room of rooms) {
					const id = new RoomId(room);
					const config = new EncryptionSettings();
					config.sharingStrategy = CollectStrategy.errorOnUnverifiedUserProblem();
					const [share] = await peer.shareRoomKey(id, [new UserId(user)], config);
					if (share.event_type !== 'm.room.encrypted') throw new Error('Unsigned offline recipient');
					const payload = JSON.parse(share.body).messages[user][device_id];
					await peer.markRequestAsSent(share.id, share.type, '{}');
					const content = JSON.parse(await peer.encryptRoomEvent(id, 'm.room.message', JSON.stringify({ msgtype: 'm.text', body: room })));
					batch.push({
						key: { type: 'm.room.encrypted', sender, content: payload },
						event: { type: 'm.room.encrypted', sender, content, event_id: `$${room}`, room_id: room, origin_server_ts: Date.now() },
					});
				}
				return batch;
			} finally {
				peer.close();
			}
		},
		{ user, device_id, keys, otk, rooms, previous },
	);
	for (const { key } of batch) {
		assert(key.content?.ciphertext);
		server.offline.events.push(key);
	}
	return batch.map(({ event }) => event);
}

async function assertReadable(page, events) {
	for (const event of events) {
		assert.equal(
			await page.evaluate(async (event) => {
				const { RoomId, DecryptionSettings, TrustRequirement, MegolmDecryptionError, DecryptionErrorCode } = await import('/recovery.js');
				try {
					const result = await window.machine.decryptRoomEvent(
						JSON.stringify(event),
						new RoomId(event.room_id),
						new DecryptionSettings(TrustRequirement.Untrusted),
					);
					return JSON.parse(result.event).content.body === event.room_id;
				} catch (error) {
					if (error instanceof MegolmDecryptionError) return DecryptionErrorCode[error.code];
					throw error;
				}
			}, event),
			true,
		);
	}
}

test('Rust offline: explicit restore preserves earlier history when a later share overlaps the backed-up session', async (t) => {
	const server = transport();
	const open = await browsers(t, server);
	const primary = await open('PRIMARY');
	const room = '!overlap:rc2';
	const previous = await primary.evaluateHandle(
		async ({ room, user, keys }) => {
			const { OlmMachine, DeviceId, DeviceLists, UserId, RoomId, EncryptionSettings, CollectStrategy, KeysUploadRequest } =
				await import('/recovery.js');
			const sender = '@sender:rc2';
			const peer = await OlmMachine.initialize(new UserId(sender), new DeviceId('SENDER'));
			const upload = (await peer.outgoingRequests()).find((req) => req instanceof KeysUploadRequest);
			const { device_keys } = JSON.parse(upload.body);
			const senderQuery = window.machine.queryKeysForUsers([new UserId(sender)]);
			await window.machine.markRequestAsSent(
				senderQuery.id,
				senderQuery.type,
				JSON.stringify({ device_keys: { [sender]: { SENDER: device_keys } } }),
			);
			const query = peer.queryKeysForUsers([new UserId(user)]);
			await peer.markRequestAsSent(query.id, query.type, JSON.stringify(keys));
			const claim = await peer.getMissingSessions([new UserId(user)]);
			await peer.markRequestAsSent(claim.id, claim.type, JSON.stringify(await window.relay('claim', JSON.parse(claim.body))));
			const id = new RoomId(room);
			const config = new EncryptionSettings();
			config.sharingStrategy = CollectStrategy.errorOnUnverifiedUserProblem();
			const [share] = await peer.shareRoomKey(id, [new UserId(user)], config);
			const delivery = { type: share.event_type, sender, content: JSON.parse(share.body).messages[user].PRIMARY };
			await peer.markRequestAsSent(share.id, share.type, '{}');
			await window.machine.receiveSyncChanges(JSON.stringify([delivery]), new DeviceLists(), new Map());
			const content = JSON.parse(await peer.encryptRoomEvent(id, 'm.room.message', JSON.stringify({ msgtype: 'm.text', body: room })));
			return {
				peer,
				first: { type: 'm.room.encrypted', sender, content, event_id: '$first', room_id: room, origin_server_ts: Date.now() },
			};
		},
		{ room, user, keys: server.keys() },
	);
	const first = await previous.evaluate(({ first }) => first);
	await assertReadable(primary, [first]);
	const code = await primary.evaluate(() => window.recovery.setup());
	await primary.evaluate(() => window.recovery.backup());
	assert.equal(server.sessions.get(first.content.session_id).key.first_message_index, 0);
	const [second] = await deliverOffline(primary, server, [room], previous);
	assert(first.content.session_id === second.content.session_id, 'Sender rotated instead of sharing the current session');
	await primary.context().close();

	const fresh = await open('FRESH');
	await fresh.evaluate(([code, keys]) => window.recovery.recover(code, keys), [code, server.keys('FRESH')]);
	server.request('FRESH', 'recover', await fresh.evaluate(() => window.signature('FRESH')));
	await fresh.evaluate(() => window.recovery.restore());
	assert.equal(server.offline.events.length, 0);
	await assertReadable(fresh, [first, second]);
	assert(!server.targeted);
});

test('Rust offline: ordinary restart and backup leave queued history for explicit restore', async (t) => {
	const { server, add } = await enrolled(t);
	const reader = await add('READER');
	await reader.evaluate(() => window.recovery.restore());
	const [queued] = await deliverOffline(reader, server, ['!queued:rc2']);
	let checked = false;
	let fetched = false;
	server.once('before:getDehydratedDevice', () => {
		checked = true;
	});
	server.once('before:dehydratedEvents', () => {
		fetched = true;
	});
	await reader.reopen();
	await reader.evaluate(() => window.recovery.backup());
	assert(!fetched, 'Routine startup fetched offline messages');
	assert(!checked, 'Routine startup fetched a healthy cached recipient');
	assert.equal(server.offline.events.length, 1);
	assert(await reader.evaluate((event) => window.missingKey(event), queued));

	await reader.evaluate(() => window.recovery.restore());
	assert(fetched);
	assert.equal(server.offline.events.length, 0);
	assert(server.sessions.has(queued.content.session_id));
	await assertReadable(reader, [queued]);
	assert(!server.targeted);
});

test('Rust offline: interrupted drain still restores backed-up messages and retries queued history after reload', async (t) => {
	const { server, add, first, second } = await enrolled(t);
	const reader = await add('READER');
	const [queued] = await deliverOffline(reader, server, ['!delayed:rc2']);
	server.once('dehydratedEvents', () => {
		throw new Error('Interrupted drain');
	});
	await assert.rejects(
		reader.evaluate(() => window.recovery.restore()),
		/Interrupted drain/,
	);
	await assertReadable(reader, [first, second]);
	assert(await reader.evaluate((event) => window.missingKey(event), queued));
	assert.equal(server.offline.events.length, 1);

	await reader.reopen();
	assert.equal((await reader.evaluate(() => window.intent())).approval, false);
	await reader.evaluate(() => window.recovery.restore());
	assert.equal(await reader.evaluate(() => window.intent()), undefined);
	await assertReadable(reader, [first, second, queued]);
	assert(!server.targeted);
});

test('Rust offline: lose every store, drain paged ciphertext, interrupt backup, restore twice and rotate', async (t) => {
	const server = transport();
	const open = await browsers(t, server);
	const primary = await open('PRIMARY');
	const code = await primary.evaluate(() => window.recovery.setup());
	await primary.evaluate(() => window.recovery.backup());
	assert(server.offline.current, 'No signed offline recipient after setup');
	const first = server.offline.current.device_id;
	const encrypted = server.vault.accountData['org.matrix.msc3814'];
	assert(encrypted?.encrypted && !JSON.stringify(server.offline.current).includes(code));
	const cached = async (page) => page.evaluate(async () => (await window.machine.dehydratedDevices().getDehydratedDeviceKey())?.toBase64());
	const original = await cached(primary);
	assert(original && !JSON.stringify([server.vault, server.offline.current]).includes(original));
	await primary.context().close();

	const fresh = await open('FRESH');
	const events = await deliverOffline(fresh, server, ['!offline:rc2', '!second:rc2', '!late:rc2']);
	const late = server.offline.events.pop();
	assert(await fresh.evaluate((event) => window.missingKey(event), events[0]));
	await assert.rejects(fresh.evaluate((keys) => window.recovery.recover('incorrect', keys), server.keys('FRESH')));
	assert(!(await cached(fresh)));
	await fresh.evaluate(([code, keys]) => window.recovery.recover(code, keys), [code, server.keys('FRESH')]);
	server.request('FRESH', 'recover', await fresh.evaluate(() => window.signature('FRESH')));
	await assert.rejects(
		fresh.evaluate(() => window.recovery.restore()),
		/Interrupted backup/,
	);
	assert(server.offline.current.device_id === first && server.offline.events.length === 2);
	await fresh.context().close();

	const retry = await open('RETRY');
	await retry.evaluate(([code, keys]) => window.recovery.recover(code, keys), [code, server.keys('RETRY')]);
	server.request('RETRY', 'recover', await retry.evaluate(() => window.signature('RETRY')));
	server.once('before:putDehydratedDevice', () => server.offline.events.push(late));
	await assert.rejects(
		retry.evaluate(() => window.recovery.restore()),
		/Stale Matrix dehydrated device/,
	);
	assert(server.sessions.size === 2 && server.offline.current.device_id === first);
	await retry.reopen();
	assert.equal(await retry.evaluate(() => window.recovery.offlineDelivery(true)), 'ready');
	server.once('putDehydratedDevice', () => {
		throw new Error('Lost replacement response');
	});
	await assert.rejects(
		retry.evaluate(() => window.recovery.restore()),
		/Lost replacement response/,
	);
	const winner = server.offline.current.device_id;
	assert(winner !== first && server.offline.events.length === 0 && server.sessions.size === 3);
	await retry.evaluate(() => window.recovery.restore());
	assert(server.offline.current.device_id === winner);
	await assertReadable(retry, events);
	const before = server.offline.current.device_id;
	const rotation = await retry.evaluate(() => window.recovery.rotate());
	assert(server.offline.current.device_id === before);
	server.once('commitRotation', () => {
		throw new Error('Lost activation');
	});
	await assert.rejects(
		retry.evaluate((version) => window.recovery.commitRotation(version), rotation.version),
		/Lost activation/,
	);
	await retry.reopen();
	await retry.evaluate(() => window.recovery.backup());
	assert(server.offline.current.device_id !== before && (await cached(retry)) !== original);
	await retry.context().close();

	const final = await open('FINAL');
	await assert.rejects(final.evaluate(([code, keys]) => window.recovery.recover(code, keys), [code, server.keys('FINAL')]));
	await final.evaluate(([code, keys]) => window.recovery.recover(code, keys), [rotation.recoveryKey, server.keys('FINAL')]);
	server.request('FINAL', 'recover', await final.evaluate(() => window.signature('FINAL')));
	await final.evaluate(() => window.recovery.restore());
	await assertReadable(final, events);
	await final.evaluate(() => window.recovery.invalidate());
	assert(!(await cached(final)));
});

test('Rust offline: failed provisioning preserves the setup code but refuses logout proof until retry', async (t) => {
	const server = transport();
	const open = await browsers(t, server);
	const primary = await open('PRIMARY');
	server.once('before:putDehydratedDevice', () => {
		throw new Error('Offline');
	});
	const code = await primary.evaluate(() => window.recovery.setup());
	assert(code && !server.offline.current);
	assert.equal(await primary.evaluate(() => window.recovery.offlineDelivery()), 'unavailable');
	const check = () => primary.evaluate(([code, keys]) => window.recovery.check(code, keys), [code, server.keys()]);
	await assert.rejects(check(), /Missing Matrix offline device/);
	assert.equal(await primary.evaluate(() => window.recovery.offlineDelivery(true)), 'ready');
	const proof = await check();
	const confirm = () => primary.evaluate((proof) => window.recovery.confirm(proof), proof);
	server.once('getDehydratedDevice', () => ({}));
	await assert.rejects(confirm(), /Missing Matrix offline device/);
	await confirm();
	const cipher = Object.values(server.vault.accountData['org.matrix.msc3814'].encrypted)[0];
	cipher.mac = `${cipher.mac[0] === 'A' ? 'B' : 'A'}${cipher.mac.slice(1)}`;
	await assert.rejects(check(), /damaged secret storage/);
});

test('Rust offline: pre-upgrade vault without a hydration secret recovers queued sessions with the original code', async (t) => {
	const server = transport();
	const open = await browsers(t, server);
	const primary = await open('PRIMARY');
	server.once('before:putDehydratedDevice', () => {
		throw new Error('Pre-upgrade server');
	});
	const code = await primary.evaluate(() => window.recovery.setup());
	delete server.vault.accountData['org.matrix.msc3814'];
	await primary.reopen();
	await primary.evaluate(() => window.recovery.backup());
	assert(server.offline.current, 'No offline upgrade for the existing vault');
	await primary.context().close();
	const fresh = await open('FRESH');
	const events = await deliverOffline(fresh, server, ['!upgrade:rc2']);
	await fresh.evaluate(([code, keys]) => window.recovery.recover(code, keys), [code, server.keys('FRESH')]);
	server.request('FRESH', 'recover', await fresh.evaluate(() => window.signature('FRESH')));
	await assert.rejects(
		fresh.evaluate(() => window.recovery.restore()),
		/Interrupted backup/,
	);
	await fresh.evaluate(() => window.recovery.restore());
	await assertReadable(fresh, events);
});

test('Rust: interrupted backup, recovery on an existing device, paged restore and fresh pending recovery after all browser stores are lost', async (t) => {
	const server = transport();
	const open = await browsers(t, server);
	const primary = await open('PRIMARY');
	const first = await primary.evaluate(() => window.encrypt('!dm:rc1'));
	const recoveryKey = await primary.evaluate(() => window.recovery.setup());
	assert(recoveryKey && !JSON.stringify(server.vault).includes(recoveryKey));
	assert.equal(server.writes, 1);
	assert.equal(server.sessions.size, 0);
	await primary.reopen();
	const pending = await primary.evaluate(() => window.recovery.lifecycle());
	assert.equal(pending.total, 1);
	assert.equal(pending.backedUp, 0);
	await primary.evaluate(() => window.recovery.backup());
	const second = await primary.evaluate(() => window.encrypt('!private:rc1'));
	await primary.evaluate(() => window.recovery.backup());
	await primary.evaluate(() => window.recovery.backup());
	assert.equal(server.writes, 3);
	assert.equal(server.sessions.size, 2);
	const sibling = await open('SIBLING');
	await primary.evaluate(() => window.approve('SIBLING'));
	assert.equal(await sibling.evaluate((event) => window.missingKey(event), first), true);
	await sibling.evaluate(([key, keys]) => window.recovery.recover(key, keys), [recoveryKey, server.keys()]);
	await sibling.evaluate(() => window.restart());
	assert.equal(await sibling.evaluate(async () => (await window.machine.crossSigningStatus()).hasSelfSigning), true);
	assert.equal(await sibling.evaluate(() => window.recovery.restore()), 2);
	await sibling.evaluate((event) => window.decrypt(event), first);
	await sibling.evaluate((event) => window.decrypt(event), second);
	assert.equal(await sibling.evaluate(() => window.recovery.restore()), 0);
	await primary.close();
	server.request('SIBLING', 'revoke', { deviceId: 'PRIMARY' });
	await sibling.close();

	const fresh = await open('FRESH');
	const keys = server.keys('FRESH');
	const recover = (key, inventory = keys) =>
		fresh.evaluate(([secret, directory]) => window.recovery.recover(secret, directory), [key, inventory]);
	await assert.rejects(recover('wrong key'));
	const mismatch = structuredClone(keys);
	mismatch.user_signing_keys[user] = mismatch.master_keys[user];
	await assert.rejects(recover(recoveryKey, mismatch));
	const auth = server.vault.backup.auth_data;
	const { signatures } = auth;
	auth.signatures = {};
	await assert.rejects(recover(recoveryKey));
	auth.signatures = signatures;
	assert.equal(await fresh.evaluate(async () => (await window.machine.crossSigningStatus()).hasSelfSigning), false);
	await recover(recoveryKey);
	const signed = await fresh.evaluate(() => window.signature('FRESH'));
	assert.deepEqual(Object.keys(signed[user]), ['FRESH']);
	server.request('FRESH', 'recover', signed);
	const { backup } = server.vault;
	const { version } = backup;
	backup.version = '0'.repeat(32);
	await assert.rejects(fresh.evaluate(() => window.recovery.restore()));
	backup.version = version;
	const entry = server.sessions.get(first.content.session_id);
	entry.room = '!other:rc1';
	await assert.rejects(fresh.evaluate(() => window.recovery.restore()));
	entry.room = first.room_id;
	const { proof } = server.sessions.get(first.content.session_id).key.session_data;
	const { ciphertext } = proof;
	proof.ciphertext = (ciphertext[0] === 'A' ? 'B' : 'A') + ciphertext.slice(1);
	await assert.rejects(fresh.evaluate(() => window.recovery.restore()));
	proof.ciphertext = ciphertext;
	assert.equal(await fresh.evaluate(() => window.recovery.restore()), 2);
	await fresh.evaluate(() => window.restart());
	await fresh.evaluate((event) => window.decrypt(event), first);
	await fresh.evaluate((event) => window.decrypt(event), second);
});

test('Rust: logout checks the current key and all local history without importing, approving, or uploading', async (t) => {
	const server = transport();
	const open = await browsers(t, server);
	const primary = await open('PRIMARY');
	const first = await primary.evaluate(() => window.encrypt('!history:rc1'));
	const code = await primary.evaluate(() => window.recovery.setup());
	const check = (page, key, keys = server.keys()) =>
		page.evaluate(([input, directory]) => window.recovery.check(input, directory), [key, keys]);
	await assert.rejects(check(primary, code), /Incomplete Matrix backup/);
	assert.equal(server.writes, 1);
	await primary.evaluate(() => window.recovery.backup());
	await assert.rejects(check(primary, 'not a recovery key'));
	const snapshot = await check(primary, code);
	assert.equal(snapshot.version, server.vault.backup.version);
	assert.equal(snapshot.count, 1);
	const confirm = () => primary.evaluate((proof) => window.recovery.confirm(proof), snapshot);
	await confirm();
	const pending = await open('PENDING');
	const keys = server.keys('PENDING');
	assert.equal(await check(pending, code, keys), undefined);
	assert.equal(await pending.evaluate(async () => (await window.machine.crossSigningStatus()).hasSelfSigning), false);
	assert.equal(await pending.evaluate(() => window.recovery.hasBackup()), false);
	assert.equal(await pending.evaluate((event) => window.missingKey(event), first), true);
	assert.equal(server.writes, 2);
	const saved = server.sessions.get(first.content.session_id);
	server.sessions.delete(first.content.session_id);
	await assert.rejects(check(primary, code), /Incomplete Matrix backup/);
	await assert.rejects(confirm());
	server.sessions.set(first.content.session_id, saved);
	const { proof } = saved.key.session_data;
	const { ciphertext } = proof;
	proof.ciphertext = (ciphertext[0] === 'A' ? 'B' : 'A') + ciphertext.slice(1);
	await assert.rejects(check(primary, code));
	proof.ciphertext = ciphertext;
	await primary.evaluate(() => window.encrypt('!new:rc1'));
	await assert.rejects(confirm());
	await primary.evaluate(() => window.recovery.backup());
	const { recoveryKey: replacement, version } = await primary.evaluate(() => window.recovery.rotate());
	await assert.rejects(check(primary, code));
	await primary.evaluate((version) => window.recovery.commitRotation(version), version);
	await assert.rejects(check(primary, code));
	assert.equal((await check(primary, replacement)).count, 2);
	await primary.close();
	await pending.close();
	const fresh = await open('FRESH');
	await fresh.evaluate(([key, directory]) => window.recovery.recover(key, directory), [replacement, server.keys('FRESH')]);
	server.request('FRESH', 'recover', await fresh.evaluate(() => window.signature('FRESH')));
	assert.equal(await fresh.evaluate(() => window.recovery.restore()), 2);
	await fresh.evaluate((event) => window.decrypt(event), first);
});
test('Rust: a lost initial setup reply returns the code only after checking the signed live backup', async (t) => {
	const server = transport();
	const open = await browsers(t, server);
	const primary = await open('PRIMARY');
	const event = await primary.evaluate(() => window.encrypt('!initial:rc1'));
	server.once('setupRecovery', () => {
		throw new Error('Dropped setup reply');
	});
	const code = await primary.evaluate(() => window.recovery.setup());
	assert(code && !JSON.stringify(server.vault).includes(code));
	await primary.reopen();
	await primary.evaluate(() => window.recovery.backup());
	const fresh = await open('FRESH');
	await fresh.evaluate(([key, keys]) => window.recovery.recover(key, keys), [code, server.keys('FRESH')]);
	server.request('FRESH', 'recover', await fresh.evaluate(() => window.signature('FRESH')));
	assert.equal(await fresh.evaluate(() => window.recovery.restore()), 1);
	await fresh.evaluate((message) => window.decrypt(message), event);
});

test('Rust: reload reconciles ambiguous setup only with exact signed recovery data and can then rotate', async (t) => {
	const server = transport();
	const open = await browsers(t, server);
	const primary = await open('PRIMARY');
	const event = await primary.evaluate(() => window.encrypt('!initial:rc1'));
	server.once('setupRecovery', () => {
		server.once('getRecovery', () => {
			throw new Error('Read unavailable');
		});
		throw new Error('Dropped setup reply');
	});
	await assert.rejects(primary.evaluate(() => window.recovery.setup()));
	await primary.reopen();
	server.once('getRecovery', (value) => {
		value.backup.auth_data.signatures = {};
		return value;
	});
	await assert.rejects(
		primary.evaluate(() => window.recovery.backup()),
		/signature/,
	);
	assert.equal(await primary.evaluate(() => window.recovery.hasBackup()), false);
	server.once('getRecovery', (value) => ({ ...value, accountData: {} }));
	await assert.rejects(primary.evaluate(() => window.recovery.backup()));
	assert.equal(await primary.evaluate(() => window.recovery.hasBackup()), false);
	await primary.reopen();
	await assert.rejects(
		primary.evaluate(() => window.recovery.backup()),
		/Interrupted backup/,
	);
	await primary.reopen();
	await primary.evaluate(() => window.recovery.backup());
	assert(server.sessions.has(event.content.session_id));
	const { version } = server.vault.backup;
	assert.equal(await primary.evaluate(() => window.recovery.version()), version);
	const next = await primary.evaluate(async () => (await window.recovery.rotate()).version);
	await primary.evaluate((version) => window.recovery.commitRotation(version), next);
	assert.equal(server.vault.backup.version, next);
	assert.notEqual(next, version);
});

test('Rust: an uncommitted setup is discarded after reload without adopting an inactive key', async (t) => {
	const server = transport();
	const open = await browsers(t, server);
	const primary = await open('PRIMARY');
	server.once('setupRecovery', () => {
		server.clearVault();
		server.once('getRecovery', () => {
			throw new Error('Read unavailable');
		});
		throw new Error('Not submitted');
	});
	await assert.rejects(primary.evaluate(() => window.recovery.setup()));
	await primary.reopen();
	await primary.evaluate(() => window.recovery.backup());
	assert.equal(await primary.evaluate(() => window.recovery.hasBackup()), false);
	await primary.evaluate(() => window.recovery.setup());
	assert.equal(await primary.evaluate(() => window.recovery.version()), server.vault.backup.version);
});

test('Rust: approval alone gives no access to earlier Megolm sessions', async (t) => {
	const server = transport();
	const open = await browsers(t, server);
	const primary = await open('PRIMARY');
	const event = await primary.evaluate(() => window.encrypt('!before:rc1'));
	const sibling = await open('SIBLING');
	await primary.evaluate(() => window.approve('SIBLING'));
	assert.equal(await sibling.evaluate(() => window.recovery.hasBackup()), false);
	await sibling.evaluate(() => window.recovery.backup());
	assert.equal(server.writes, 0);
	await assert.rejects(
		sibling.evaluate(() => window.recovery.restore()),
		/No Matrix backup key/,
	);
	assert.equal(await sibling.evaluate((message) => window.missingKey(message), event), true);
});

for (const sent of [false, true]) {
	test(`Rust: first backup reuses a ${sent ? 'sent' : 'queued'} backup request after verification`, async (t) => {
		const server = transport();
		const open = await browsers(t, server);
		const primary = await open('PRIMARY');
		const event = await primary.evaluate(() => window.encrypt('!dm:rc1'));
		await primary.evaluate(async (sent) => {
			await window.machine.requestMissingSecretsIfNeeded();
			if (!sent) return;
			const request = (await window.machine.outgoingRequests()).find((item) => item.event_type === 'm.secret.request');
			const { request_id } = JSON.parse(request.body).messages['@owner:rc1']['*'];
			localStorage.setItem('rc-matrix:["@owner:rc1","PRIMARY"]:backup-request', request_id);
			await window.machine.markRequestAsSent(request.id, request.type, '{}');
		}, sent);
		await primary.evaluate(async () => {
			await window.recovery.setup();
			await window.recovery.backup();
		});
		assert(server.sessions.has(event.content.session_id));
	});
}

test('Rust: recovery records approval before activation and revalidates interrupted history after losing local storage', async (t) => {
	const { server, open, first, second, key } = await enrolled(t);
	const fresh = await open('FRESH');
	const recover = (code) =>
		fresh.evaluate(([code, keys]) => window.recovery.recover(code, keys, false, true), [code, server.keys('FRESH')]);
	const intent = () => fresh.evaluate(() => window.intent());
	const restore = () => fresh.evaluate(() => window.recovery.restore());
	await assert.rejects(recover('wrong key'));
	assert.equal(await intent(), undefined);
	await recover(key);
	const { version } = server.vault.backup;
	const fingerprint = await fresh.evaluate(() => window.machine.identityKeys.ed25519.toBase64());
	const expected = { version, fingerprint, approval: true };
	assert.deepEqual(await intent(), expected);
	server.request('FRESH', 'recover', await fresh.evaluate(() => window.signature('FRESH')));

	server.once('restoreKeys', ({ rooms }) => ({ rooms }));
	await assert.rejects(restore(), /Incomplete Matrix backup/);
	assert.deepEqual(await intent(), expected);
	await fresh.evaluate(() => localStorage.clear());
	await fresh.reopen();
	assert.equal(await fresh.evaluate(() => window.recovery.version()), version);
	assert.deepEqual(await intent(), expected);
	const [imported, missing] = server.sessions.keys().next().value === first.content.session_id ? [first, second] : [second, first];
	await assertReadable(fresh, [imported]);
	assert(await fresh.evaluate((event) => window.missingKey(event), missing));

	// The first page must authenticate again even though Rust already holds its session.
	server.once('restoreKeys', (page) => {
		const entry = page.rooms[imported.room_id].sessions[imported.content.session_id];
		entry.is_verified = !entry.is_verified;
		return page;
	});
	await assert.rejects(restore());
	assert.deepEqual(await intent(), expected);
	assert.equal(await restore(), 1);
	assert.equal(await intent(), undefined);
	for (const event of [first, second]) await fresh.evaluate((event) => window.decrypt(event), event);
});

test('Rust: manual restore survives a failed lookup and offline drain without marking an interrupted approval', async (t) => {
	const { server, add } = await enrolled(t);
	const reader = await add('READER');
	const intent = () => reader.evaluate(() => window.intent());
	const restore = () => reader.evaluate(() => window.recovery.restore());
	assert.equal((await intent()).approval, false);
	assert.equal(await restore(), 2);
	assert.equal(await intent(), undefined);

	server.once('getRecovery', () => {
		throw new Error('Interrupted lookup');
	});
	await assert.rejects(restore(), /Interrupted lookup/);
	await reader.reopen();
	const pending = await intent();
	assert.equal(pending.version, server.vault.backup.version);
	assert.equal(pending.fingerprint, await reader.evaluate(() => window.machine.identityKeys.ed25519.toBase64()));
	assert(!pending.approval);
	server.once('dehydratedEvents', () => {
		throw new Error('Interrupted drain');
	});
	await assert.rejects(restore(), /Interrupted drain/);
	assert.deepEqual(await intent(), pending);
	await reader.evaluate(() => window.recovery.backup());
	assert.deepEqual(await intent(), pending);
	assert.equal(await restore(), 0);
	assert.equal(await intent(), undefined);
});

test('Rust: logout deletes the IndexedDB stores immediately after successful or rejected recovery without reloading', async (t) => {
	const { server, open, primary, key, first } = await enrolled(t);
	const logout = async (page, id) => {
		const deleted = await page.evaluate(async (id) => {
			const stores = (await indexedDB.databases()).map(({ name }) => name).filter((name) => name.startsWith(`${id}::matrix-sdk-crypto`));
			if (!stores.includes(`${id}::matrix-sdk-crypto`)) throw new Error('Missing persistent Rust store');
			window.machine.close();
			await Promise.all(
				stores.map(
					(name) =>
						new Promise((resolve, reject) => {
							const request = indexedDB.deleteDatabase(name);
							request.onsuccess = () => resolve();
							request.onerror = () => reject(request.error);
							request.onblocked = () => reject(new Error(`Logout blocked deleting ${name}`));
						}),
				),
			);
			return !(await indexedDB.databases()).some(({ name }) => stores.includes(name));
		}, id);
		assert.equal(deleted, true);
	};
	const reader = await open('READER');
	await primary.evaluate(() => window.approve('READER'));
	const keys = server.keys();
	await reader.evaluate(([key, keys]) => window.recovery.recover(key, keys), [key, keys]);
	assert.equal(await reader.evaluate(() => window.recovery.restore()), 2);
	await reader.evaluate((event) => window.decrypt(event), first);
	await reader.evaluate(([key, keys]) => window.recovery.check(key, keys), [key, keys]);
	await logout(reader, 'READER');
	await primary.evaluate(([key, keys]) => window.recovery.check(key, keys), [key, keys]);
	await primary.evaluate((user) => {
		localStorage.setItem(`rc-matrix:${JSON.stringify([user, 'PRIMARY'])}:trust:${user}`, JSON.stringify({ master: 'other' }));
	}, user);
	await assert.rejects(
		primary.evaluate(([key, keys]) => window.recovery.recover(key, keys), [key, keys]),
		/Matrix signing identity changed/,
	);
	await logout(primary, 'PRIMARY');
});

test('Rust: mixed-quality copies preserve earlier Megolm history and verified provenance through recovery and rotation', async (t) => {
	const server = transport();
	const open = await browsers(t, server);
	const primary = await open('PRIMARY');
	const room = '!overlap:rc1';
	const first = await primary.evaluate((room) => window.encrypt(room), room);
	const second = await primary.evaluate((room) => window.encrypt(room), room);
	const id = first.content.session_id;
	assert.equal(second.content.session_id, id);
	const code = await primary.evaluate(() => window.recovery.setup());
	await primary.evaluate(
		async ({ room, id }) => {
			const { MatrixRecovery, OlmMachine } = await import('/recovery.js');
			const local = await window.recovery.requireLocal();
			const [item] = JSON.parse(await window.machine.exportRoomKeys(() => true));
			// Advance the exported Megolm ratchet one step so the second real Rust backup cannot decrypt message zero.
			const bytes = Uint8Array.from(atob(item.session_key), (c) => c.charCodeAt(0));
			const view = new DataView(bytes.buffer);
			if (bytes.length !== 165 || view.getUint32(1) !== 0) throw new Error('Expected initial Megolm export');
			const last = await crypto.subtle.importKey('raw', bytes.slice(101, 133), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
			bytes.set(new Uint8Array(await crypto.subtle.sign('HMAC', last, new Uint8Array([3]))), 101);
			view.setUint32(1, 1);
			const later = { ...item, session_key: btoa(String.fromCharCode(...bytes)).replace(/=+$/, '') };
			for (const [index, key] of [item, later].entries()) {
				const staging = await OlmMachine.initialize(window.machine.userId, window.machine.deviceId);
				try {
					await staging.importExportedRoomKeys(JSON.stringify([key]), () => undefined);
					await staging.enableBackupV1(local.key.megolmV1PublicKey.publicKeyBase64, local.version);
					const { rooms } = JSON.parse((await staging.backupRoomKeys()).body);
					const entry = rooms[room].sessions[id];
					if (entry.first_message_index !== index) throw new Error('Unexpected Rust session index');
					entry.is_verified = index === 1;
					entry.forwarded_count = index + 1;
					// Only the later copy knows who owned the sender keys.
					const writer = index === 1 ? window.recovery : new MatrixRecovery(staging, window.relay);
					await writer.protect(local, rooms);
					await window.relay('backupKeys', { rooms, version: local.version });
				} finally {
					staging.close();
				}
			}
		},
		{ room, id },
	);
	const assertOverlap = () => {
		const { key, earlier } = server.sessions.get(id);
		assert.equal(key.first_message_index, 1);
		assert.equal(key.is_verified, true);
		assert.equal(key.forwarded_count, 2);
		assert.equal(earlier.first_message_index, 0);
		assert.equal(earlier.is_verified, false);
	};
	assertOverlap();
	const recover = async (device, key) => {
		const page = await open(device);
		await page.evaluate(([key, keys]) => window.recovery.recover(key, keys), [key, server.keys(device)]);
		server.request(device, 'recover', await page.evaluate((device) => window.signature(device), device));
		return page;
	};
	await primary.close();
	const sibling = await recover('SIBLING', code);
	const selective = () => sibling.evaluate(([room, session]) => window.recovery.restoreSession(room, session), [room, id]);
	const copy = server.sessions.get(id);
	const { proof } = copy.earlier.session_data;
	copy.earlier.session_data.proof = copy.key.session_data.proof;
	await assert.rejects(selective());
	copy.earlier.session_data.proof = proof;
	assert.equal(await selective(), 'restored');
	for (const event of [first, second]) await sibling.evaluate((e) => window.decrypt(e), event);
	server.once('restoreKeys', ({ rooms }) => ({ rooms }));
	await assert.rejects(
		sibling.evaluate(() => window.recovery.restore()),
		/Incomplete Matrix backup/,
	);
	server.once('readStage', ({ earlier, ...page }) => page);
	await assert.rejects(
		sibling.evaluate(() => window.recovery.rotate()),
		/Unexpected Matrix staging content/,
	);
	await sibling.reopen();
	const { recoveryKey: rotated, version } = await sibling.evaluate(() => window.recovery.rotate());
	await sibling.evaluate((version) => window.recovery.commitRotation(version), version);
	assertOverlap();
	await sibling.close();
	const fresh = await recover('FRESH', rotated);
	assert.equal(await fresh.evaluate(() => window.recovery.restore()), 1);
	for (const event of [first, second]) await fresh.evaluate((e) => window.decrypt(e), event);
});

test('Rust: selective restore authenticates the exact session and leaves other history unavailable', async (t) => {
	const { server, first, second, add } = await enrolled(t);
	const sibling = await add('SIBLING');
	const restore = ({ room_id, content: { session_id } }) =>
		sibling.evaluate(([room, session]) => window.recovery.restoreSession(room, session), [room_id, session_id]);
	assert.equal(await restore({ ...first, room_id: second.room_id }), 'absent');
	server.respondWith([]);
	await assert.rejects(restore(first), /Invalid Matrix backup sessions/);
	server.respondWith({
		[second.room_id]: { sessions: { [second.content.session_id]: server.sessions.get(second.content.session_id).key } },
	});
	await assert.rejects(restore(first), /Unexpected Matrix backup session/);
	server.respondWith(undefined);
	const entry = server.sessions.get(first.content.session_id);
	const original = entry.key;
	entry.key = server.sessions.get(second.content.session_id).key;
	await assert.rejects(restore(first));
	assert.equal(await sibling.evaluate((event) => window.missingKey(event), first), true);
	entry.key = original;
	assert.equal(await restore(first), 'restored');
	assert.deepEqual(server.targeted, { version: server.vault.backup.version, roomId: first.room_id, sessionId: first.content.session_id });
	await sibling.evaluate((event) => window.decrypt(event), first);
	assert.equal(await sibling.evaluate((event) => window.missingKey(event), second), true);
});

test('Rust: rotation reloads unheld history, preserves sender proofs, retries interrupted uploads and replaces stale recovery', async (t) => {
	const { server, open, primary, first, second, key, add } = await enrolled(t);
	const sibling = await add('SIBLING');
	const previous = server.vault.backup.version;
	assert.equal(await sibling.evaluate((event) => window.missingKey(event), first), true);
	const prior = server.sessions.get(second.content.session_id).key.session_data;
	const { proof } = prior;
	prior.proof = server.sessions.get(first.content.session_id).key.session_data.proof;
	await assert.rejects(sibling.evaluate(() => window.recovery.rotate()));
	assert.equal(server.vault.backup.version, previous);
	prior.proof = proof;
	server.once('stageKeys', () => {
		throw new Error('Dropped stage reply');
	});
	await assert.rejects(
		sibling.evaluate(() => window.recovery.rotate()),
		/Dropped stage reply/,
	);
	assert.equal(server.vault.backup.version, previous);
	assert.equal(server.sessions.size, 2);
	const [prepared] = server.stages.keys();
	assert(prepared);
	assert.equal((await sibling.evaluate(() => window.recovery.lifecycle())).rotation, 'preparing');
	const oldReader = await add('OLDREADER');
	assert.equal(await oldReader.evaluate(() => window.recovery.restore()), 2);
	await oldReader.evaluate((event) => window.decrypt(event), first);
	await oldReader.close();
	await sibling.reopen();
	await sibling.evaluate(() => window.recovery.backup());
	assert.equal((await sibling.evaluate(() => window.recovery.lifecycle())).rotation, 'ready');
	const { recoveryKey: rotated, version } = await sibling.evaluate(() => window.recovery.rotate());
	assert.equal(version, prepared);
	assert(rotated && rotated !== key && !JSON.stringify(server.stages.get(prepared).body).includes(rotated));
	assert(await sibling.evaluate((secret) => !JSON.stringify([localStorage, sessionStorage]).includes(secret), rotated));
	await sibling.reopen();
	await sibling.evaluate(() => window.recovery.backup());
	assert(await sibling.evaluate(async (secret) => (await window.recovery.rotate()).recoveryKey === secret, rotated));
	assert.equal(await sibling.evaluate(() => window.recovery.version()), previous);
	assert.equal(server.vault.backup.version, previous);
	await sibling.evaluate((version) => window.recovery.commitRotation(version), version);
	assert.equal(server.vault.backup.version, prepared);
	assert.equal(await sibling.evaluate(() => window.recovery.version()), prepared);
	const state = await sibling.evaluate(() => window.recovery.lifecycle());
	assert.equal(state.rotation, undefined);
	assert.equal(state.total, 2);
	assert.equal(state.backedUp, 2);
	assert.equal(server.sessions.size, 2);
	await sibling.evaluate((event) => window.decrypt(event), second);
	assert.equal(await primary.evaluate(() => window.recovery.stale()), true);
	await assert.rejects(primary.evaluate(() => window.recovery.rotate()));
	await assert.rejects(primary.evaluate(() => window.recovery.restore()));
	assert.equal(
		await primary.evaluate((event) => window.recovery.restoreSession(event.room_id, event.content.session_id), first),
		'skipped',
	);
	await assert.rejects(primary.evaluate(([secret, keys]) => window.recovery.recover(secret, keys), [key, server.keys()]));
	assert.equal(await primary.evaluate(() => window.recovery.version()), previous);
	await primary.evaluate(([secret, keys]) => window.recovery.recover(secret, keys), [rotated, server.keys()]);
	assert.equal(await primary.evaluate(() => window.recovery.stale()), false);
	await primary.close();
	await sibling.close();

	const fresh = await open('FRESH');
	const recover = (secret) =>
		fresh.evaluate(([recoveryKey, keys]) => window.recovery.recover(recoveryKey, keys), [secret, server.keys('FRESH')]);
	await assert.rejects(recover(key));
	await recover(rotated);
	server.request('FRESH', 'recover', await fresh.evaluate(() => window.signature('FRESH')));
	assert.equal(await fresh.evaluate(() => window.recovery.restore()), 2);
	await fresh.evaluate((event) => window.decrypt(event), first);
	await fresh.evaluate((event) => window.decrypt(event), second);
});

test('Rust: replacement backup must match the signed live public key and discard any old pending upload', async (t) => {
	const { server, primary, add } = await enrolled(t);
	const sibling = await add('SIBLING');
	const pending = await sibling.evaluate(() => window.encrypt('!pending:rc1'));
	server.interruptUpload();
	await assert.rejects(
		sibling.evaluate(() => window.recovery.backup()),
		/Interrupted backup/,
	);
	const version = await primary.evaluate(async () => (await window.recovery.rotate()).version);
	await primary.evaluate((version) => window.recovery.commitRotation(version), version);
	const replacement = await primary.evaluate(async () => (await window.machine.getBackupKeys()).decryptionKey.toBase64());
	const accept = () => sibling.evaluate((secret) => window.recovery.acceptBackup(secret), replacement);
	await assert.rejects(
		sibling.evaluate(async () => window.recovery.acceptBackup((await window.machine.getBackupKeys()).decryptionKey.toBase64())),
	);
	const auth = server.vault.backup.auth_data;
	const { signatures } = auth;
	auth.signatures = {};
	await assert.rejects(accept());
	assert.equal(await sibling.evaluate(() => window.recovery.stale()), true);
	auth.signatures = signatures;
	await accept();
	assert.equal(await sibling.evaluate(() => window.recovery.stale()), false);
	await sibling.evaluate(() => window.recovery.backup());
	assert(server.sessions.has(pending.content.session_id));
	await sibling.evaluate(() => window.restart());
	assert.equal(await sibling.evaluate(() => window.recovery.version()), server.vault.backup.version);
	assert.equal(
		await primary.evaluate((event) => window.recovery.restoreSession(event.room_id, event.content.session_id), pending),
		'restored',
	);
	await primary.evaluate((event) => window.decrypt(event), pending);
});

test('Rust: identity reset retires the persisted backup key without losing local history for a new vault', async (t) => {
	const { primary, server, first, key } = await enrolled(t);
	const previous = server.vault.backup.auth_data.public_key;
	server.once('restoreKeys', ({ rooms }) => ({ rooms }));
	await assert.rejects(
		primary.evaluate(() => window.recovery.restore()),
		/Incomplete Matrix backup/,
	);
	assert.equal((await primary.evaluate(() => window.intent())).version, server.vault.backup.version);
	await primary.evaluate(() => window.recovery.rotate());
	server.clearVault();
	await primary.evaluate(async () => {
		await window.machine.bootstrapCrossSigning(true);
		await window.recovery.invalidate();
	});
	assert.equal(await primary.evaluate(() => window.machine.isBackupEnabled()), false);
	assert.equal(await primary.evaluate(() => window.recovery.hasBackup()), false);
	await primary.evaluate(() => window.restart());
	assert.equal(await primary.evaluate(() => window.recovery.version()), undefined);
	assert.equal(await primary.evaluate(() => window.intent()), undefined);
	assert.equal((await primary.evaluate(() => window.recovery.lifecycle())).rotation, undefined);
	assert.equal(await primary.evaluate(() => window.machine.isBackupEnabled()), false);
	assert.equal(
		await primary.evaluate(
			async (old) => (await window.machine.getBackupKeys()).decryptionKey?.megolmV1PublicKey.publicKeyBase64 === old,
			previous,
		),
		false,
	);
	await primary.evaluate(() => window.recovery.backup());
	assert.equal(await primary.evaluate((event) => window.missingKey(event), first), false);
	const fresh = await primary.evaluate(() => window.recovery.setup());
	assert(fresh && fresh !== key);
	assert(server.vault.backup.auth_data.public_key !== previous);
	assert(server.sessions.has(first.content.session_id));
});

test('Rust: same-session work reuses only an unchanged complete in-memory audit', async (t) => {
	const { server, primary, first } = await enrolled(t);
	const initial = server.pages;
	const next = await primary.evaluate((room) => window.encrypt(room), first.room_id);
	assert.equal(first.content.session_id, next.content.session_id);
	await primary.evaluate(() => window.recovery.backup());
	assert.equal(server.pages, initial);
	server.changeSnapshot();
	server.once('restoreKeys', ({ rooms }) => ({ rooms }));
	await assert.rejects(
		primary.evaluate(() => window.recovery.backup()),
		/Incomplete Matrix backup/,
	);
	await primary.evaluate(() => window.recovery.backup());
	const checked = server.pages;
	await primary.evaluate(() => window.recovery.backup());
	assert.equal(server.pages, checked);
	server.once('getRecovery', (value) => {
		value.backup.auth_data.signatures = {};
		return value;
	});
	await assert.rejects(
		primary.evaluate(() => window.recovery.backup()),
		/signature/,
	);
	await primary.reopen();
	server.once('restoreKeys', ({ rooms }) => ({ rooms }));
	await assert.rejects(
		primary.evaluate(() => window.recovery.backup()),
		/Incomplete Matrix backup/,
	);
});

test('Rust: authenticated inventory detects truncated, duplicated and substituted pages and rejects unstable snapshots', async (t) => {
	const { server, primary, add } = await enrolled(t);
	const sibling = await add('SIBLING');
	const truncate = ({ rooms }) => ({ rooms });
	await primary.reopen();
	server.once('restoreKeys', truncate);
	await assert.rejects(primary.evaluate(() => window.recovery.backup()));
	server.once('restoreKeys', truncate);
	await assert.rejects(sibling.evaluate(() => window.recovery.restore()));
	server.once('backupStatus', (value) => ({ ...value, digest: '0'.repeat(64) }));
	await assert.rejects(sibling.evaluate(() => window.recovery.restore()));
	server.once('restoreKeys', (first) => {
		server.once('restoreKeys', () => ({ rooms: first.rooms }));
		return first;
	});
	await assert.rejects(primary.evaluate(() => window.recovery.rotate()));
	server.once('restoreKeys', (page) => {
		server.changeSnapshot();
		return page;
	});
	await assert.rejects(primary.evaluate(() => window.recovery.rotate()));
	assert.equal(server.stages.size, 0);
	assert.equal(server.sessions.size, 2);

	// Every returned proof is genuine, and both status reads agree, but a different valid session took the place of page two.
	const { version } = server.vault.backup;
	const snapshot = server.request('PRIMARY', 'backupStatus', { version });
	await primary.evaluate(() => window.encrypt('!third:rc1'));
	await primary.evaluate(() => window.recovery.backup());
	server.once('backupStatus', () => {
		server.once('backupStatus', () => snapshot);
		return snapshot;
	});
	server.once('restoreKeys', (first) => {
		server.once('restoreKeys', () => server.request('SIBLING', 'restoreKeys', { version, after: '2' }));
		return first;
	});
	await assert.rejects(
		sibling.evaluate(() => window.recovery.restore()),
		/Incomplete Matrix backup/,
	);
});

test('Rust: incomplete stage, damaged proofs and inconsistent receipts block key release; cancellation preserves old and unsent history', async (t) => {
	const { server, primary, add } = await enrolled(t);
	const previous = server.vault.backup.version;
	const third = await primary.evaluate(() => window.encrypt('!offline:rc1'));
	server.once('readStage', ({ rooms, count, etag }) => ({ rooms, count, etag }));
	await assert.rejects(primary.evaluate(() => window.recovery.rotate()));
	assert(server.sessions.has(third.content.session_id));
	const { rotation, rotationVersion } = await primary.evaluate(() => window.recovery.lifecycle());
	assert.equal(rotation, 'preparing');
	await assert.rejects(
		primary.evaluate((version) => window.recovery.commitRotation(version), rotationVersion),
		/not ready/,
	);
	const overstate = (page) => {
		if (page.next) server.once('readStage', overstate);
		return { ...page, count: page.count + 1 };
	};
	server.once('stageKeys', overstate);
	server.once('readStage', overstate);
	await assert.rejects(primary.evaluate(() => window.recovery.rotate()));
	server.once('readStage', (page) => {
		const [room] = Object.values(page.rooms);
		Object.values(room.sessions)[0].session_data.proof.ciphertext = 'AAAA';
		return page;
	});
	await assert.rejects(primary.evaluate(() => window.recovery.rotate()));
	server.once('readStage', (first) => {
		server.once('readStage', (next) => ({ ...next, etag: `${next.etag}0` }));
		return first;
	});
	await assert.rejects(primary.evaluate(() => window.recovery.rotate()));
	await primary.evaluate((version) => window.recovery.cancelRotation(version), rotationVersion);
	assert.equal(server.stages.size, 0);
	assert.equal(server.vault.backup.version, previous);
	await primary.reopen();
	assert.equal((await primary.evaluate(() => window.recovery.lifecycle())).rotation, undefined);
	const reader = await add('READER');
	assert.equal(await reader.evaluate(() => window.recovery.restore()), 3);
	await reader.evaluate((event) => window.decrypt(event), third);
});

test('Rust: a newer live write or competing commit cannot be lost to a stale prepared rotation', async (t) => {
	const { server, primary, add } = await enrolled(t);
	const sibling = await add('SIBLING');
	const previous = server.vault.backup.version;
	const first = await primary.evaluate(async () => (await window.recovery.rotate()).version);
	const late = await sibling.evaluate(() => window.encrypt('!late:rc1'));
	await sibling.evaluate(() => window.recovery.backup());
	const { pages } = server;
	await assert.rejects(
		primary.evaluate((version) => window.recovery.commitRotation(version), first),
		/Stale Matrix rotation/,
	);
	assert.equal(server.pages, pages);
	assert.equal(server.vault.backup.version, previous);
	assert(server.sessions.has(late.content.session_id));
	await primary.evaluate((version) => window.recovery.cancelRotation(version), first);
	const next = await primary.evaluate(async () => (await window.recovery.rotate()).version);
	const { recoveryKey: saved, version } = await sibling.evaluate(() => window.recovery.rotate());
	await sibling.evaluate((version) => window.recovery.commitRotation(version), version);
	const winner = server.vault.backup.version;
	assert.notEqual(winner, previous);
	await assert.rejects(primary.evaluate((version) => window.recovery.commitRotation(version), next));
	await primary.reopen();
	await assert.rejects(primary.evaluate(() => window.recovery.backup()));
	assert.equal(server.vault.backup.version, winner);
	assert(server.sessions.has(late.content.session_id));
	assert.equal(await primary.evaluate(() => window.recovery.stale()), true);
	await primary.evaluate(([secret, keys]) => window.recovery.recover(secret, keys), [saved, server.keys()]);
	await primary.evaluate(() => window.recovery.backup());
	assert.equal((await primary.evaluate(() => window.recovery.lifecycle())).rotation, undefined);
	assert.equal(server.vault.backup.version, winner);
});

for (const crash of ['confirmation', 'activation', 'installation']) {
	test(`Rust: persisted confirmation recovers a crash during ${crash} without server rollback`, async (t) => {
		const { server, primary, first, second } = await enrolled(t);
		const previous = server.vault.backup.version;
		const prepared = await primary.evaluate(async () => (await window.recovery.rotate()).version);
		assert(server.stages.has(prepared));
		if (crash === 'confirmation') {
			server.once('beforeCommit', () => {
				throw new Error('Commit unavailable');
			});
		} else if (crash === 'activation') {
			server.once('commitRotation', () => {
				throw new Error('Dropped commit reply');
			});
		} else {
			await primary.evaluate(() => {
				window.machine.saveBackupDecryptionKey = async () => {
					throw new Error('Blocked local install');
				};
			});
		}
		await assert.rejects(
			primary.evaluate((version) => window.recovery.commitRotation(version), prepared),
			/Commit unavailable|Dropped commit reply|Blocked local install/,
		);
		assert.equal(server.vault.backup.version, crash === 'confirmation' ? previous : prepared);
		assert(server.sessions.has(first.content.session_id) && server.sessions.has(second.content.session_id));
		await primary.reopen();
		const pending = await primary.evaluate(() => window.recovery.lifecycle());
		assert.equal(pending.rotation, 'committing');
		assert.equal(pending.rotationVersion, prepared);
		await assert.rejects(
			primary.evaluate((version) => window.recovery.commitRotation(version), previous),
			/Matrix rotation changed/,
		);
		await assert.rejects(
			primary.evaluate((version) => window.recovery.cancelRotation(version), previous),
			/Matrix rotation changed/,
		);
		await primary.evaluate(() => window.recovery.backup());
		assert.equal(await primary.evaluate(() => window.recovery.version()), prepared);
		assert.equal(await primary.evaluate(() => window.machine.isBackupEnabled()), true);
		assert.equal((await primary.evaluate(() => window.recovery.lifecycle())).rotation, undefined);
		assert.equal(server.vault.backup.version, prepared);
	});
}

test('Rust: one bad proof at the end of a multi-session page prevents importing any of that page', async (t) => {
	const server = transport(100);
	const open = await browsers(t, server);
	const primary = await open('PRIMARY');
	const events = await primary.evaluate(async () => {
		const events = [];
		for (let i = 0; i < 40; i++) events.push(await window.encrypt('!long:rc1', true));
		return events;
	});
	const key = await primary.evaluate(() => window.recovery.setup());
	await primary.evaluate(() => window.recovery.backup());
	assert.equal(server.sessions.size, events.length);
	const sibling = await open('SIBLING');
	await primary.evaluate(() => window.approve('SIBLING'));
	await sibling.evaluate(([key, keys]) => window.recovery.recover(key, keys), [key, server.keys()]);
	server.once('restoreKeys', (page) => {
		const entries = Object.values(page.rooms['!long:rc1'].sessions);
		entries.at(-1).session_data.proof = entries[0].session_data.proof;
		return page;
	});
	await assert.rejects(sibling.evaluate(() => window.recovery.restore()));
	assert.equal((await sibling.evaluate(() => window.recovery.lifecycle())).total, 0);
	assert.equal(await sibling.evaluate(() => window.recovery.restore()), events.length);
	for (const event of [events[0], events.at(-1)]) await sibling.evaluate((event) => window.decrypt(event), event);
});

test('Rust: long history preserves authenticated sessions through rotation without downloading a fresh restore again on backup', async (t) => {
	const size = 1000;
	const server = transport(100);
	const open = await browsers(t, server);
	const primary = await open('PRIMARY');
	const samples = await primary.evaluate(async (size) => {
		const samples = [];
		for (let i = 0; i < size; i++) {
			const event = await window.encrypt(`!history${i}:rc1`);
			if (i === 0 || i === size / 2 || i === size - 1) samples.push(event);
		}
		return samples;
	}, size);
	const key = await primary.evaluate(() => window.recovery.setup());
	const start = performance.now();
	await primary.evaluate(() => window.recovery.backup());
	const uploaded = performance.now();
	assert.equal(server.sessions.size, size);
	const sibling = await open('SIBLING');
	await primary.evaluate(() => window.approve('SIBLING'));
	await sibling.evaluate(([key, keys]) => window.recovery.recover(key, keys), [key, server.keys()]);
	const before = server.pages;
	const restoring = performance.now();
	assert.equal(await sibling.evaluate(() => window.recovery.restore()), size);
	const restored = performance.now();
	const pages = server.pages - before;
	assert.equal(pages, 10);
	for (const event of samples) await sibling.evaluate((event) => window.decrypt(event), event);
	const prior = server.pages;
	const checking = performance.now();
	await sibling.evaluate(() => window.recovery.backup());
	const checked = performance.now();
	const extra = server.pages - prior;
	const previous = server.vault.backup.version;
	const { recoveryKey: replacement, version } = await sibling.evaluate(() => window.recovery.rotate());
	const ready = performance.now();
	assert.equal(server.vault.backup.version, previous);
	await sibling.evaluate((version) => window.recovery.commitRotation(version), version);
	const committed = performance.now();
	assert.notEqual(server.vault.backup.version, previous);
	assert.equal(server.sessions.size, size);
	const fresh = await open('FRESH');
	await sibling.close();
	await primary.close();
	await fresh.evaluate(([key, keys]) => window.recovery.recover(key, keys), [replacement, server.keys('FRESH')]);
	server.request('FRESH', 'recover', await fresh.evaluate(() => window.signature('FRESH')));
	assert.equal(await fresh.evaluate(() => window.recovery.restore()), size);
	for (const event of samples) await fresh.evaluate((event) => window.decrypt(event), event);
	t.diagnostic(
		`Rust sessions=${size} pages=${pages} backup_ms=${Math.round(uploaded - start)} restore_ms=${Math.round(restored - restoring)} ` +
			`recheck_ms=${Math.round(checked - checking)} redundant_pages=${extra} prepare_ms=${Math.round(ready - checked)} commit_ms=${Math.round(committed - ready)}`,
	);
	assert.equal(extra, 0, 'a successful complete restore already authenticated this snapshot');
});

test('Rust: empty rotation still requires confirmation and leaves a usable enabled backup', async (t) => {
	const server = transport();
	const open = await browsers(t, server);
	const primary = await open('PRIMARY');
	await primary.evaluate(() => window.recovery.setup());
	const previous = server.vault.backup.version;
	const version = await primary.evaluate(async () => (await window.recovery.rotate()).version);
	assert.equal(server.vault.backup.version, previous);
	await primary.evaluate((version) => window.recovery.commitRotation(version), version);
	assert.notEqual(server.vault.backup.version, previous);
	assert.equal(await primary.evaluate(() => window.machine.isBackupEnabled()), true);
});
