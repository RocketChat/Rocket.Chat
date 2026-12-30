import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, test } from 'node:test';

import { chromium } from 'playwright';
import { build } from 'vite';

import { directory } from './directory.mjs';

const source = process.env.MATRIX_SOURCE || resolve(import.meta.dirname, '../src');
const user = '@owner:rc1';
const encrypted = 'm.room.encrypted';
const secret = 'm.secret.request';
const roomRequest = 'm.room_key_request';

function relay() {
	const server = directory({ failFirstSend: false });
	const keys = () => server.request(user, 'A', 'devices', {}).keys;
	return {
		keys,
		take(id) {
			const { events, ids } = server.request(user, id, 'controlSync', { peer: user });
			server.request(user, id, 'controlAck', { ids });
			return events;
		},
		signatures: () => server.request(user, 'A', 'getRecovery', {}).backup.auth_data.signatures,
		request(id, op, body) {
			if (op === 'controlSend') {
				const devices = keys().device_keys[user];
				assert(body.txnId && [secret, roomRequest, encrypted].includes(body.type));
				assert.deepEqual(Object.keys(body.messages), [user]);
				for (const [target, content] of Object.entries(body.messages[user])) {
					assert(target !== id && devices[target], 'must address another known device');
					if (body.type === encrypted) {
						assert(Object.keys(content).sort().join() === 'algorithm,ciphertext,sender_key');
						assert(content.algorithm === 'm.olm.v1.curve25519-aes-sha2');
						assert(content.sender_key === devices[id].keys[`curve25519:${id}`]);
						assert(Object.keys(content.ciphertext).join() === devices[target].keys[`curve25519:${target}`]);
					} else {
						assert(content.requesting_device_id === id && content.request_id);
						assert(!/"(?:secret|session_key|private_key)":/.test(JSON.stringify(content)), 'plaintext secret on transport');
					}
				}
			}
			return server.request(user, id, op, body);
		},
	};
}

let browser;
let output;

before(async () => {
	assert(existsSync(resolve(source, 'MatrixGossip.ts')), 'Matrix secret and room-key gossip is unavailable');
	({ output } = await build({
		configFile: false,
		root: import.meta.dirname,
		base: './',
		logLevel: 'error',
		plugins: [
			{
				name: 'gossip-check',
				resolveId(id) {
					if (id === 'gossip-test') return `\0${id}`;
				},
				load(id) {
					if (id === '\0gossip-test')
						return `export * from '${source}/MatrixGossip.ts'; export * from '${source}/MatrixRecovery.ts';
					export { OlmMachine, DeviceId, UserId, KeysUploadRequest, EncryptionSettings, DecryptionSettings, RoomId,
					TrustRequirement, LocalTrust, initAsync } from '@matrix-org/matrix-sdk-crypto-wasm';`;
				},
			},
		],
		build: {
			write: false,
			rolldownOptions: { input: 'gossip-test', preserveEntrySignatures: 'strict', output: { entryFileNames: 'gossip.js' } },
		},
	}));
	browser = await chromium.launch();
});

after(() => browser?.close());

async function clients(t) {
	const server = relay();
	const open = async (id) => {
		const page = await browser.newPage();
		t.after(() => page.close());
		await page.exposeFunction('request', (op, body) => server.request(id, op, body));
		await page.route('**/*', (route) => {
			const { origin, pathname } = new URL(route.request().url());
			if (origin !== 'https://matrix.test') return route.abort();
			if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
			const asset = output.find(({ fileName }) => `/${fileName}` === pathname);
			if (!asset) return route.abort();
			return asset.type === 'chunk'
				? route.fulfill({ contentType: 'text/javascript', body: asset.code })
				: route.fulfill({ contentType: 'application/wasm', body: Buffer.from(asset.source) });
		});
		await page.goto('https://matrix.test/');
		await page.evaluate(
			async ({ id, user }) => {
				const {
					initAsync,
					OlmMachine,
					DeviceId,
					UserId,
					KeysUploadRequest,
					MatrixGossip,
					MatrixRecovery,
					RoomId,
					EncryptionSettings,
					DecryptionSettings,
					TrustRequirement,
					LocalTrust,
				} = await import('/gossip.js');
				await initAsync();
				window.restart = async () => {
					window.machine?.close();
					const m = await OlmMachine.initialize(new UserId(user), new DeviceId(id), id);
					m.roomKeyRequestsEnabled = false;
					m.roomKeyForwardingEnabled = false;
					window.machine = m;
					window.recovery = new MatrixRecovery(m, window.request);
					window.gossip = new MatrixGossip(m, window.request, window.recovery);
					for (const item of await m.outgoingRequests()) {
						if (item instanceof KeysUploadRequest) {
							const result = await window.request('upload', JSON.parse(item.body));
							await m.markRequestAsSent(item.id, item.type, JSON.stringify(result));
						}
					}
				};
				await window.restart();
				if (id === 'A') {
					const init = await window.machine.bootstrapCrossSigning(false);
					await window.request('signing', JSON.parse(init.uploadSigningKeysRequest.body));
					await window.request('signatures', JSON.parse(init.uploadSignaturesRequest.body));
				}
				window.device = (target) => window.machine.getDevice(new UserId(user), new DeviceId(target));
				window.trust = async (target) => (await window.device(target)).setLocalTrust(LocalTrust.Verified);
				window.encrypt = async (room) => {
					const roomId = new RoomId(room);
					await window.machine.shareRoomKey(roomId, [], new EncryptionSettings());
					const content = JSON.parse(
						await window.machine.encryptRoomEvent(roomId, 'm.room.message', JSON.stringify({ msgtype: 'm.text', body: 'history' })),
					);
					return { room_id: room, sender: user, type: 'm.room.encrypted', content, origin_server_ts: Date.now(), event_id: '$test' };
				};
				window.decrypt = async (event) => {
					const decrypted = await window.machine.decryptRoomEvent(
						JSON.stringify(event),
						new RoomId(event.room_id),
						new DecryptionSettings(TrustRequirement.Untrusted),
					);
					return JSON.parse(decrypted.event).content.body;
				};
			},
			{ id, user },
		);
		return {
			page,
			step: (events = [], action, keys = server.keys()) =>
				page.evaluate(({ events, action, keys }) => window.gossip.step(keys, events, action), { events, action, keys }),
			restart: () => page.evaluate(() => window.restart()),
		};
	};
	const a = await open('A');
	const b = await open('B');
	await a.page.evaluate(async (keys) => {
		const query = window.machine.queryKeysForUsers([window.machine.userId]);
		await window.machine.markRequestAsSent(query.id, query.type, JSON.stringify(keys));
		const device = await window.device('B');
		try {
			await window.request('signatures', JSON.parse((await device.verify()).body));
		} finally {
			device.free();
		}
	}, server.keys());
	return { a, b, ...server };
}

const request = { type: 'request' };
const provide = { type: 'provide', deviceId: 'B' };

test('logout after gossip and a rejected directory releases the Rust stores immediately', async (t) => {
	const { a, b, take, keys } = await clients(t);
	await b.step([], request);
	await a.step(take('A'), provide);
	assert.equal((await b.step(take('B'))).received, true);
	const invalid = keys();
	invalid.device_keys[user].B.keys['ed25519:B'] = invalid.device_keys[user].A.keys['ed25519:A'];
	await assert.rejects(a.step([], provide, invalid), /Unverified Matrix gossip device/);
	for (const { page } of [a, b]) {
		await page.evaluate(async () => {
			window.machine.close();
			const stores = (await indexedDB.databases()).filter(({ name }) => name.includes('::matrix-sdk-crypto'));
			if (!stores.some(({ name }) => name.endsWith('::matrix-sdk-crypto'))) throw new Error('missing Rust store before logout');
			for (const { name } of stores) {
				await new Promise((resolve, reject) => {
					const deletion = indexedDB.deleteDatabase(name);
					deletion.onblocked = () => reject(new Error('Gossip blocked logout'));
					deletion.onerror = () => reject(deletion.error);
					deletion.onsuccess = () => resolve();
				});
			}
		});
	}
});

test('approved devices need explicit secret consent; Rust imports each signing key and authenticates a rotated backup after reload', async (t) => {
	const { a, b, take, keys, signatures } = await clients(t);
	await a.page.evaluate(async () => {
		await window.recovery.setup();
	});
	await assert.rejects(a.step([], provide));
	await b.step([], request);
	const requests = take('A');
	assert(requests.every(({ type }) => type === secret));
	assert.deepEqual(requests.map(({ content }) => content.name).sort(), [
		'm.cross_signing.master',
		'm.cross_signing.self_signing',
		'm.cross_signing.user_signing',
		'm.megolm_backup.v1',
	]);
	assert.equal(new Set(requests.map(({ content }) => content.request_id)).size, 4);
	await assert.rejects(a.step([{ ...requests[0], sender: '@other:rc1' }]));
	assert.deepEqual((await a.step(requests)).requests, ['B']);
	assert.deepEqual((await a.step()).requests, ['B']);
	assert.equal(take('B').length, 0);
	await assert.rejects(a.step([], { type: 'provide', deviceId: 'A' }));
	await a.step([], provide);
	const replies = take('B');
	assert.equal(replies.length, 4);
	assert(replies.every(({ type }) => type === encrypted));
	const wrong = structuredClone(replies[0]);
	wrong.content.ciphertext = { other: Object.values(wrong.content.ciphertext)[0] };
	await assert.rejects(b.step([wrong]));
	await b.restart();
	assert.equal((await b.step(replies.slice(0, 1))).received, false);
	const valid = signatures()[user];
	delete signatures()[user];
	await assert.rejects(b.step(replies.slice(1)), /backup signature/);
	assert.equal(await b.page.evaluate(() => window.recovery.hasBackup()), false);
	signatures()[user] = valid;
	await b.restart();
	assert.deepEqual(await b.step(), { received: true, requests: [], hasBackupKey: true });
	assert(await b.page.evaluate(async () => (await window.machine.getIdentity(window.machine.userId)).isVerified()));
	await a.step(take('A'));
	const event = await a.page.evaluate(() => window.encrypt('!migration:rc1'));
	const version = await a.page.evaluate(async () => (await window.recovery.rotate()).version);
	assert.equal(await b.page.evaluate(() => window.recovery.stale()), false, 'preparation must not invalidate the current gossip key');
	await a.page.evaluate((version) => window.recovery.commitRotation(version), version);
	await b.restart();
	assert.equal(await b.page.evaluate(() => window.recovery.stale()), true);
	await b.step([], request);
	const replacement = take('A');
	assert.deepEqual(
		replacement.map(({ content }) => content.name),
		['m.megolm_backup.v1'],
	);
	await a.step(replacement, provide);
	assert.equal((await b.step(take('B'))).received, true);
	assert.equal(await b.page.evaluate(() => window.recovery.stale()), false);
	await assert.rejects(b.page.evaluate((ev) => window.decrypt(ev), event));
	await b.page.evaluate(() => window.recovery.restore());
	assert.equal(await b.page.evaluate((ev) => window.decrypt(ev), event), 'history');
	const revoked = structuredClone(keys());
	delete revoked.device_keys[user].B;
	await assert.rejects(a.step(requests, provide, revoked));
	assert.equal(take('B').length, 0);
});

test('without a vault, only explicit signing key requests are serviced and cancellation withdraws consent', async (t) => {
	const { a, b, take } = await clients(t);
	await b.page.evaluate(() => window.machine.requestMissingSecretsIfNeeded());
	await b.step();
	assert.equal(take('A').length, 0, 'autoqueued Rust requests require explicit consent');
	await b.step([], request);
	const requests = take('A');
	assert.equal(requests.length, 3);
	const cancel = requests.map(({ type, sender, content }) => ({
		type,
		sender,
		content: {
			requesting_device_id: 'B',
			action: 'request_cancellation',
			request_id: content.request_id,
		},
	}));
	assert.deepEqual((await a.step([...requests, ...cancel])).requests, []);
	await assert.rejects(a.step([], provide));
	await b.step([], request);
	await a.step(take('A'), provide);
	assert.deepEqual(await b.step(take('B')), { received: true, requests: [], hasBackupKey: false });
});

test('only interactive trust allows automatic forwarding, and the recovered Rust session decrypts the original history', async (t) => {
	const { a, b, take, keys } = await clients(t);
	const event = await a.page.evaluate(() => window.encrypt('!room:rc1'));
	const missing = {
		type: 'missing',
		event,
		roomId: event.room_id,
		sessionId: event.content.session_id,
		senderKey: event.content.sender_key,
	};
	await assert.rejects(b.page.evaluate((ev) => window.decrypt(ev), event));
	await b.page.evaluate(async (directory) => {
		const query = window.machine.queryKeysForUsers([window.machine.userId]);
		await window.machine.markRequestAsSent(query.id, query.type, JSON.stringify(directory));
		await (await window.machine.getIdentity(window.machine.userId)).verify();
	}, keys());
	await b.step([], missing);
	await b.step([], missing);
	const requests = take('A');
	assert.equal(requests.length, 1);
	assert.equal(requests[0].type, roomRequest);
	assert(requests[0].content.body.session_id === event.content.session_id);
	await a.step(requests);
	assert.equal(take('B').length, 0, 'approval alone must not release room history');
	await a.page.evaluate(() => window.trust('B'));
	await a.step(requests);
	const forwarded = take('B');
	assert.deepEqual(
		forwarded.map(({ type }) => type),
		[encrypted],
	);
	await b.step(forwarded);
	assert.equal(await b.page.evaluate((ev) => window.decrypt(ev), event), 'history');
	for (const { page } of [a, b])
		assert.equal(await page.evaluate(() => window.machine.roomKeyRequestsEnabled || window.machine.roomKeyForwardingEnabled), false);
});
