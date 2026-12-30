import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { chromium, firefox, webkit } from 'playwright';
import { require as requireTs } from 'tsx/cjs/api';
import { build } from 'vite';

import { directory } from './directory.mjs';

const input = resolve(process.env.MATRIX_SOURCE || resolve(import.meta.dirname, '../src'), 'MatrixDevice.ts');

async function openBrowser(t, request, storageState) {
	assert(existsSync(input), 'No MatrixDevice capability to exchange Megolm text');
	const { output } = await build({
		configFile: false,
		root: import.meta.dirname,
		base: './',
		logLevel: 'error',
		plugins: [
			{
				name: 'raw-megolm-check',
				resolveId(id) {
					if (id === 'device-test') return `\0${id}`;
				},
				load(id) {
					if (id === '\0device-test')
						return `
					export * from '${input}';
					export { DecryptionSettings, DecryptionErrorCode, DeviceLists, MegolmDecryptionError, RoomId, TrustRequirement, UserId }
						from '@matrix-org/matrix-sdk-crypto-wasm';`;
				},
			},
		],
		build: {
			write: false,
			rolldownOptions: { input: 'device-test', preserveEntrySignatures: 'strict', output: { entryFileNames: 'device.js' } },
		},
	});
	const browser = await { chromium, firefox, webkit }[process.env.MATRIX_TEST_BROWSER ?? 'chromium'].launch();
	t.after(() => browser.close());
	const page = await browser.newPage({ storageState });
	await page.exposeFunction('relay', request);
	await page.addInitScript(() => {
		window.resetDevice = async (device) => {
			const { userId, currentDeviceId } = await device.devices();
			const { body, master } = await device.stageIdentityReset();
			try {
				await window.relay(userId, currentDeviceId, 'resetIdentity', body);
			} catch (error) {
				if (!(await device.finishIdentityReset(master))) throw error;
				return;
			}
			if (!(await device.finishIdentityReset(master))) throw new Error('Reset was not committed');
		};
	});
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
	return page;
}

const local = '@owner:rc1';
const remote = '@other:hs1';
const third = '@invitee:hs2';
const roomId = '!history:rc1';

async function openHistory(page, users = [local, remote], sync = true) {
	await page.evaluate(
		async ({ users, roomId, sync }) => {
			const { MatrixDevice } = await import('/device.js');
			window.openHistoryDevice = async (user, id) => {
				const d = await MatrixDevice.open(user, id, (op, body) => window.relay(user, id, op, body));
				await d.publish();
				return d;
			};
			[window.owner, window.other, window.invitee] = await Promise.all(users.map((u) => window.openHistoryDevice(u, 'WEB')));
			if (sync) await Promise.all([window.owner.sync(), window.other.sync(), window.invitee?.sync()]);
			window.sendHistory = async (id, peers = users.slice(0, 2), config, membership, audience) => ({
				type: 'm.room.encrypted',
				event_id: `$${id}`,
				room_id: roomId,
				sender: users[0],
				origin_server_ts: Date.now(),
				content: await window.owner.encrypt(roomId, peers, `private-text-${id}`, config, membership, audience),
			});
		},
		{ users, roomId, sync },
	);
}

function readHistory(page, event, who = 'other') {
	return page.evaluate(({ event, who }) => window[who].decrypt(event.room_id, event), { event, who });
}

const replacement = { rel_type: 'm.replace', event_id: '$original' };

function withRelation(event, relation) {
	const content = { ...event.content };
	if (relation === undefined) delete content['m.relates_to'];
	else content['m.relates_to'] = relation;
	return { ...event, content };
}

test('encrypted edits: Rust binds the target, hides both bodies and reads the revision after delayed key delivery', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	await openHistory(page);
	const original = await page.evaluate(() => window.sendHistory('original'));
	const edit = await page.evaluate(
		async ({ original, users }) => ({
			...original,
			event_id: '$edit',
			content: await window.owner.encrypt(original.room_id, users, 'private revision', undefined, undefined, undefined, original.event_id),
		}),
		{ original, users: [local, remote] },
	);
	assert.deepEqual(edit.content['m.relates_to'], replacement);
	assert(!JSON.stringify(edit).includes('private revision'));
	assert(!('m.new_content' in edit.content || 'body' in edit.content));
	const inner = await page.evaluate(
		async (event) => {
			const { DecryptionSettings, RoomId, TrustRequirement } = await import('/device.js');
			const policy = new DecryptionSettings(TrustRequirement.Untrusted);
			const result = await window.owner.machine.decryptRoomEvent(JSON.stringify(event), new RoomId(event.room_id), policy);
			const { type, content } = JSON.parse(result.event);
			return { type, content };
		},
		withRelation(edit, undefined),
	);
	assert.deepEqual(inner, {
		type: 'm.room.message',
		content: {
			'msgtype': 'm.text',
			'body': '* private revision',
			'm.relates_to': replacement,
			'm.new_content': { msgtype: 'm.text', body: 'private revision' },
		},
	});
	const expected = { replacement: original.event_id, body: 'private revision' };
	assert.deepEqual(await readHistory(page, edit, 'owner'), expected);
	await assert.rejects(readHistory(page, edit), /Waiting for Matrix room key/);
	relay.release();
	await assert.rejects(readHistory(page, withRelation(edit, { ...replacement, event_id: '$another' })), /replacement/i);
	await assert.rejects(readHistory(page, withRelation(edit, undefined)), /replacement/i);
	await assert.rejects(readHistory(page, { ...edit, content: { ...edit.content, device_id: 'OTHER' } }), /sender/i);
	assert.deepEqual(await readHistory(page, edit), expected);
	assert.equal(await readHistory(page, original), 'private-text-original');
	await assert.rejects(readHistory(page, { ...edit, event_id: '$duplicate' }), /replay/i);
	for (const [body, target] of [
		['text', 'invalid'],
		[{ msgtype: 'm.image', body: 'photo' }, original.event_id],
	]) {
		await assert.rejects(
			page.evaluate(
				([room, peers, body, target]) => window.owner.encrypt(room, peers, body, undefined, undefined, undefined, target),
				[roomId, [local, remote], body, target],
			),
			/replacement/i,
		);
	}
});

async function encryptRaw(page, original, content, type = 'm.room.message') {
	return page.evaluate(
		async ({ original, type, content }) => {
			const { RoomId } = await import('/device.js');
			const encrypted = await window.owner.machine.encryptRoomEvent(new RoomId(original.room_id), type, JSON.stringify(content));
			return { ...original, event_id: '$edit', content: JSON.parse(encrypted) };
		},
		{ original, type, content },
	);
}

const thread = {
	'rel_type': 'm.thread',
	'event_id': '$original',
	'is_falling_back': true,
	'm.in_reply_to': { event_id: '$original' },
};

test('Encrypted quotes: an explicit target cannot be silently removed or changed, even inside a thread', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	await openHistory(page);
	const original = await page.evaluate(() => window.sendHistory('original'));
	relay.release();
	for (const threaded of [false, true]) {
		const reply = await page.evaluate(
			async ({ original, users, threaded }) => ({
				...original,
				event_id: threaded ? '$threadQuote' : '$quote',
				content: await window.owner.encrypt(original.room_id, users, 'private response', undefined, undefined, undefined, {
					replyTo: '$chosen',
					...(threaded && { thread: original.event_id, previous: '$latest' }),
				}),
			}),
			{ original, users: [local, remote], threaded },
		);
		const relation = reply.content['m.relates_to'];
		assert.deepEqual(relation['m.in_reply_to'], { event_id: '$chosen' });
		await assert.rejects(readHistory(page, withRelation(reply, { ...relation, 'm.in_reply_to': { event_id: '$other' } })), /reply/i);
		await assert.rejects(readHistory(page, withRelation(reply, threaded ? thread : undefined)), /reply/i);
		assert.equal(await readHistory(page, reply), 'private response');
	}
});

test('Encrypted quotes: outer-only replies interoperate, strip only legacy reply fallbacks and pin the target', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	await openHistory(page);
	const original = await page.evaluate(() => window.sendHistory('original'));
	const raw = await encryptRaw(page, original, { msgtype: 'm.text', body: '> <@other:hs1> old text\n> more\n\ncurrent response' });
	relay.release();
	const reply = withRelation(raw, { 'm.in_reply_to': { event_id: '$selected' } });
	assert.equal(await readHistory(page, reply), 'current response');
	await assert.rejects(readHistory(page, withRelation(raw, { 'm.in_reply_to': { event_id: '$different' } })), /replay/i);
	const intentional = await encryptRaw(page, original, { msgtype: 'm.text', body: '> a blockquote\n\nnot a fallback' });
	assert.equal(await readHistory(page, withRelation(intentional, reply.content['m.relates_to'])), '> a blockquote\n\nnot a fallback');
});

test('encrypted threads: text and media bind the root inside Megolm and carry a Matrix-compatible fallback', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	await openHistory(page);
	const original = await page.evaluate(() => window.sendHistory('original'));
	const media = {
		msgtype: 'm.file',
		body: 'private caption',
		filename: 'private.txt',
		info: { mimetype: 'text/plain', size: 5 },
		file: {
			url: 'mxc://host/file',
			v: 'v2',
			key: { alg: 'A256CTR', kty: 'oct', ext: true, key_ops: ['encrypt', 'decrypt'], k: 'A'.repeat(43) },
			iv: 'A'.repeat(22),
			hashes: { sha256: 'A'.repeat(43) },
		},
	};
	relay.release();
	for (const message of ['private reply', media]) {
		const reply = await page.evaluate(
			async ({ original, users, message }) => ({
				...original,
				event_id: typeof message === 'string' ? '$reply' : '$file',
				content: await window.owner.encrypt(original.room_id, users, message, undefined, undefined, undefined, {
					thread: original.event_id,
				}),
			}),
			{ original, users: [local, remote], message },
		);
		assert.deepEqual(reply.content['m.relates_to'], thread);
		assert(!/private|mxc:|key_ops/.test(JSON.stringify(reply.content)));
		await assert.rejects(readHistory(page, withRelation(reply, undefined)), /thread/i);
		await assert.rejects(readHistory(page, withRelation(reply, { ...thread, event_id: '$different' })), /thread/i);
		assert.deepEqual(await readHistory(page, reply), message);
	}
});

test('encrypted threads: latest-event fallback does not change the root; peers can omit the fallback', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	await openHistory(page);
	const original = await page.evaluate(() => window.sendHistory('original'));
	const raw = await encryptRaw(page, original, { msgtype: 'm.text', body: 'private' });
	relay.release();
	assert.equal(await readHistory(page, withRelation(raw, { rel_type: 'm.thread', event_id: original.event_id })), 'private');
	const reply = await page.evaluate(
		async ({ original, users, previous }) => ({
			...original,
			event_id: '$second',
			content: await window.owner.encrypt(original.room_id, users, 'next', undefined, undefined, undefined, {
				thread: original.event_id,
				previous,
			}),
		}),
		{ original, users: [local, remote], previous: raw.event_id },
	);
	assert.deepEqual(reply.content['m.relates_to'], { ...thread, 'm.in_reply_to': { event_id: raw.event_id } });
	assert.equal(await readHistory(page, reply), 'next');
});

test('encrypted threads: accept an outer-only client reply to the latest event but pin the root across reload', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	await openHistory(page);
	const original = await page.evaluate(() => window.sendHistory('original'));
	const raw = await encryptRaw(page, original, { msgtype: 'm.text', body: 'private' });
	relay.release();
	const reply = withRelation(raw, { ...thread, 'm.in_reply_to': { event_id: '$latest' } });
	await assert.rejects(readHistory(page, withRelation(raw, { ...thread, event_id: raw.event_id })), /thread/i);
	await assert.rejects(readHistory(page, withRelation(raw, { ...thread, event_id: 'invalid' })), /thread/i);
	assert.equal(await readHistory(page, reply), 'private');
	await page.reload();
	await openHistory(page);
	await assert.rejects(readHistory(page, withRelation(raw, { ...thread, event_id: '$other' })), /replay/i);
	await assert.rejects(readHistory(page, raw), /replay/i);
	assert.equal(await readHistory(page, reply), 'private');
});

test('encrypted edits: Element outer-only relation is pinned across reload and cannot be changed while queued', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	await openHistory(page);
	const original = await page.evaluate(() => window.sendHistory('original'));
	const raw = await encryptRaw(page, original, {
		'msgtype': 'm.text',
		'body': '* fallback',
		'm.mentions': {},
		'm.new_content': { msgtype: 'm.text', body: 'updated', format: 'org.matrix.custom.html', formatted_body: '<b>updated</b>' },
	});
	relay.release();
	const edit = withRelation(raw, replacement);
	const expected = { replacement: original.event_id, body: 'updated' };
	assert.deepEqual(
		await page.evaluate((event) => {
			const result = window.other.decrypt(event.room_id, event);
			event.content['m.relates_to'].event_id = '$later';
			return result;
		}, edit),
		expected,
	);
	await page.reload();
	await openHistory(page);
	await assert.rejects(readHistory(page, withRelation(edit, { ...replacement, event_id: '$later' })), /replay/i);
	assert.deepEqual(await readHistory(page, edit), expected);
});

test('encrypted edits: never treat unbound, non-text or verification payloads as revisions or ordinary messages', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	await openHistory(page);
	const original = await page.evaluate(() => window.sendHistory('original'));
	relay.release();
	const text = { msgtype: 'm.text', body: 'updated' };
	const content = { ...text, 'body': '* updated', 'm.new_content': text };
	const raw = await encryptRaw(page, original, content);
	for (const relation of [
		undefined,
		{ rel_type: 'm.reference', event_id: '$original' },
		{ rel_type: 'm.replace' },
		{ ...replacement, event_id: '$edit' },
		{ ...replacement, event_id: 'invalid' },
		{ ...replacement, key: 'other' },
	]) {
		await assert.rejects(readHistory(page, withRelation(raw, relation)), /replacement/i);
	}
	await assert.rejects(readHistory(page, withRelation(original, { ...replacement, event_id: '$another' })), /replacement/i);
	for (const wrong of [
		{ ...content, msgtype: 'm.image' },
		{ ...content, msgtype: 'm.key.verification.request' },
		{ ...content, 'm.relates_to': { rel_type: 'm.reference', event_id: '$original' } },
		...[
			null,
			{ ...text, body: 3 },
			{ ...text, msgtype: 'm.file' },
			{ ...text, msgtype: 'm.key.verification.request' },
			{ ...text, 'm.relates_to': replacement },
			{ ...text, 'm.new_content': text },
			{ ...text, file: {} },
		].map((item) => ({ ...content, 'm.new_content': item })),
	]) {
		await assert.rejects(readHistory(page, withRelation(await encryptRaw(page, original, wrong), replacement)), /replacement/i);
	}
	const verification = await encryptRaw(page, original, content, 'm.key.verification.start');
	await assert.rejects(readHistory(page, withRelation(verification, replacement)), /replacement/i);
});

test('a pre-upgrade fingerprint reads matching history offline but cannot authorize a fresh share or another sender', async (t) => {
	const relay = directory({ failFirstSend: false });
	let offline = false;
	const page = await openBrowser(t, (user, device, op, body) => {
		if (offline && user === remote && op === 'query' && body.device_keys[local]) throw new Error('sender directory unavailable');
		return relay.request(user, device, op, body);
	});
	await openHistory(page);
	const event = await page.evaluate(() => window.sendHistory('old-pin'));
	relay.release();
	assert.equal(await readHistory(page, event), 'private-text-old-pin');
	const store = `rc-matrix:${JSON.stringify([remote, 'WEB'])}`;
	const pin = `${store}:peer:${local}`;
	await page.evaluate(
		({ trust, pin }) => {
			const { devices } = JSON.parse(localStorage.getItem(trust));
			localStorage.setItem(pin, devices.WEB);
			localStorage.removeItem(trust);
		},
		{ trust: `${store}:trust:${local}`, pin },
	);
	await page.reload();
	offline = true;
	await openHistory(page, [local, remote], false);
	assert.equal(await readHistory(page, event), 'private-text-old-pin');
	await assert.rejects(
		page.evaluate(([room, peers]) => window.other.encrypt(room, peers, 'new'), [roomId, [local, remote]]),
		/directory unavailable/,
	);
	await page.evaluate((pin) => localStorage.setItem(pin, 'another fingerprint'), pin);
	await assert.rejects(readHistory(page, event), /directory unavailable/);
});

test('logout can erase the Rust stores immediately after directory checks, encryption and decryption', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	await openHistory(page);
	const event = await page.evaluate(() => window.sendHistory('before-logout'));
	relay.release();
	assert.equal(await readHistory(page, event), 'private-text-before-logout');
	await page.evaluate(
		async (users) => {
			await Promise.all([window.owner.close(true), window.other.close(true)]);
			for (const user of users) {
				const prefix = `rc-matrix:${JSON.stringify([user, 'WEB'])}`;
				for (const suffix of ['matrix-sdk-crypto', 'matrix-sdk-crypto-meta']) {
					await new Promise((resolve, reject) => {
						const request = indexedDB.deleteDatabase(`${prefix}::${suffix}`);
						request.onsuccess = () => resolve();
						request.onerror = () => reject(request.error);
						request.onblocked = () => reject(new Error('Rust still holds a retired login store'));
					});
				}
			}
		},
		[local, remote],
	);
	assert.equal(await page.evaluate(async () => (await indexedDB.databases()).some(({ name }) => name.startsWith('rc-matrix:['))), false);
});

test('Warm directory: only repeat sends with the same live audience avoid another room query', async (t) => {
	const { matrixAudience } = requireTs('../../../apps/meteor/ee/server/api/matrixDeviceRoom.ts', import.meta.url);
	const relay = directory({ failFirstSend: false });
	const users = [local, remote, third];
	const state = new Map(
		users.map((user) => [`m.room.member:${user}`, { eventId: `$join${user}`, getContent: () => ({ membership: 'join' }) }]),
	);
	const membership = 'a'.repeat(64);
	const audience = (revision) => matrixAudience(roomId, state, revision.repeat(64));
	let queries = 0;
	let revoked = false;
	const page = await openBrowser(t, (user, device, op, body) => {
		const result = relay.request(user, device, op, body);
		if (user === local && op === 'query') {
			queries++;
			if (revoked && result.device_keys[local]) delete result.device_keys[local][device];
		}
		return result;
	});
	await openHistory(page, users);
	const send = (id, hash) => page.evaluate((args) => window.sendHistory(...args), [id, users, undefined, membership, hash]);
	const first = await send('cold', audience('1'));
	relay.release();
	queries = 0;
	const next = await send('warm', audience('1'));
	assert.equal(queries, 0, 'redundant directory refresh for an unchanged channel');
	assert.equal(next.content.session_id, first.content.session_id);
	assert.equal(await readHistory(page, next, 'invitee'), 'private-text-warm');

	await page.evaluate((users) => window.owner.inspectRoom(users), users);
	for (const [id, hash] of [
		['after-inspection', audience('1')],
		['new-revision', audience('2')],
		['missing', undefined],
		['still-missing', undefined],
		['invalid', 'x'.repeat(64)],
		['still-invalid', 'x'.repeat(64)],
	]) {
		queries = 0;
		const event = await send(id, hash);
		assert(queries > 0, `missing directory refresh: ${id}`);
		assert.equal(await readHistory(page, event), `private-text-${id}`);
	}
	await send('active', audience('2'));
	revoked = true;
	await assert.rejects(send('revoked', audience('3')), /pending or unavailable/);
	await assert.rejects(send('old-after-failure', audience('2')), /pending or unavailable/);
});

test('Warm directory: a pinned device change or queued Rust refresh still blocks a repeated DM', async (t) => {
	const relay = directory({ failFirstSend: false });
	let queries = 0;
	const page = await openBrowser(t, (user, device, op, body) => {
		if (user === local && op === 'query') queries++;
		return relay.request(user, device, op, body);
	});
	await openHistory(page);
	const send = (id) => page.evaluate((id) => window.sendHistory(id, undefined, undefined, undefined, 'd'.repeat(64)), id);
	await send('cold');
	queries = 0;
	const key = `rc-matrix:${JSON.stringify([local, 'WEB'])}:trust:${remote}`;
	const previous = await page.evaluate((key) => {
		const previous = localStorage.getItem(key);
		const pins = JSON.parse(previous);
		pins.devices.WEB = 'changed';
		localStorage.setItem(key, JSON.stringify(pins));
		return previous;
	}, key);
	await assert.rejects(send('changed-pin'), /device identity changed/);
	assert.equal(queries, 0, 'the warm path must check pins');
	await page.evaluate(([key, value]) => localStorage.setItem(key, value), [key, previous]);
	await send('recovered');
	assert(queries > 0, 'a failed send must evict the previous directory');
	queries = 0;
	await send('warm');
	assert.equal(queries, 0);
	relay.replaceIdentity();
	await page.evaluate(async (user) => {
		const { DeviceLists, UserId } = await import('/device.js');
		await window.owner.machine.receiveSyncChanges('[]', new DeviceLists([new UserId(user)], []), new Map(), new Set());
	}, remote);
	await assert.rejects(send('replaced'), /Unaccepted Matrix device keys|device identity changed/);
	assert(queries > 0, 'Rust requested a refresh');
});

test('M07: reload respects elapsed time, missed invitation withdrawal and the resolved history audience', async (t) => {
	const { matrixAudience, resolveMatrixDeviceRoom } = requireTs('../../../apps/meteor/ee/server/api/matrixDeviceRoom.ts', import.meta.url);
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	const users = [local, remote, third];
	const epoch = Date.now();
	const setTime = (elapsed) => page.clock.setFixedTime(new Date(epoch + elapsed));
	await setTime(0);
	await openHistory(page, users);
	const room = { t: 'p', federated: true, federation: { mrid: roomId } };
	const state = new Map();
	const set = (key, eventId, content) => state.set(key, { eventId, getContent: () => content });
	set('m.room.create:', '$create', {});
	set('m.room.join_rules:', '$rules', { join_rule: 'invite' });
	set('m.room.encryption:', '$encryption', { algorithm: 'm.megolm.v1.aes-sha2', rotation_period_ms: 60000 });
	for (const user of users.slice(0, 2)) set(`m.room.member:${user}`, `$join${user}`, { membership: 'join' });
	const send = async (id) => {
		const { peers, encryption, membership } = resolveMatrixDeviceRoom(local, room, state, 'info');
		const audience = matrixAudience(roomId, state, 'd'.repeat(64));
		return page.evaluate((args) => window.sendHistory(...args), [id, peers, encryption, membership, audience]);
	};
	const first = await send('first');
	relay.release();
	assert.equal(await readHistory(page, first), 'private-text-first');
	await page.reload();
	await setTime(59999);
	await openHistory(page, users);
	assert.equal((await send('before')).content.session_id, first.content.session_id);
	await page.reload();
	await setTime(60000);
	await openHistory(page, users);
	let last = first;
	const rotated = async (id) => {
		const event = await send(id);
		assert.notEqual(event.content.session_id, last.content.session_id, id);
		assert.equal(await readHistory(page, event), `private-text-${id}`);
		last = event;
	};
	await rotated('expired');
	const key = `m.room.member:${third}`;
	set(key, '$invited', { membership: 'invite' });
	await rotated('invite');
	set(key, '$withdrawn', { membership: 'leave' });
	set(key, '$secondInvite', { membership: 'invite' });
	await page.reload();
	await openHistory(page, users);
	await rotated('withdrawn-and-reinvited');
	for (const policy of ['joined', 'invited', 'shared', 'world_readable', 'joined']) {
		set('m.room.history_visibility:', `$policy-${policy}-${last.event_id}`, { history_visibility: policy });
		await rotated(`visibility-${policy}-${last.event_id}`);
	}
	const prior = last;
	set(key, '$nowJoined', { membership: 'join' });
	await rotated('joined');
	assert.equal(await readHistory(page, last, 'invitee'), 'private-text-joined');
	await assert.rejects(readHistory(page, prior, 'invitee'), /Waiting for Matrix room key/);
	await assert.rejects(readHistory(page, first, 'invitee'), /Waiting for Matrix room key/);
});

test('M07: a delayed room-key acknowledgement cannot release ciphertext after the session expires', async (t) => {
	const relay = directory({ failFirstSend: false });
	const start = Date.now();
	let delayed = true;
	const page = await openBrowser(t, async (...args) => {
		const result = relay.request(...args);
		if (delayed && args[2] === 'send') {
			delayed = false;
			await page.clock.setFixedTime(new Date(start + 60000));
		}
		return result;
	});
	await page.clock.setFixedTime(new Date(start));
	await openHistory(page);
	const send = () =>
		page.evaluate(() => window.sendHistory('fresh', undefined, { algorithm: 'm.megolm.v1.aes-sha2', rotation_period_ms: 60000 }));
	await assert.rejects(send(), /expired/i);
	const event = await send();
	relay.release();
	assert.equal(await readHistory(page, event), 'private-text-fresh');
});

test('M08: rereads are idempotent, but the same index cannot identify another event across reload or restore', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	await openHistory(page);
	const [first, next, unseen] = await page.evaluate(async () => [
		await window.sendHistory('one'),
		await window.sendHistory('two'),
		await window.sendHistory('unseen'),
	]);
	assert.equal(first.content.session_id, next.content.session_id);
	relay.release();
	assert.equal(await readHistory(page, next), 'private-text-two');
	assert.equal(await readHistory(page, first), 'private-text-one');
	assert.equal(await readHistory(page, { ...first, unsigned: { age: 234 } }), 'private-text-one');
	await page.reload();
	await openHistory(page);
	await assert.rejects(readHistory(page, { ...first, event_id: '$copy' }), /replay/i);
	await assert.rejects(readHistory(page, { ...next, origin_server_ts: next.origin_server_ts + 1 }), /replay/i);
	assert.equal(await readHistory(page, first), 'private-text-one');
	await page.evaluate(async (user) => {
		const key = await window.other.setupRecovery();
		await window.other.backup();
		await window.other.close();
		window.other = await window.openHistoryDevice(user, 'REPLACEMENT');
		await window.other.recover(key);
	}, remote);
	await assert.rejects(readHistory(page, { ...first, event_id: '$restored-copy' }), /replay/i);
	assert.equal(await readHistory(page, first), 'private-text-one');
	assert.equal(await readHistory(page, unseen), 'private-text-unseen');
	await assert.rejects(readHistory(page, { ...unseen, event_id: '$other-restored-copy' }), /replay/i);
	assert.equal(await readHistory(page, unseen), 'private-text-unseen');
});

test('M08: a delayed room key binds the original event, not later changes to the caller’s object', async (t) => {
	const relay = directory({ failFirstSend: false });
	let pending = false;
	const page = await openBrowser(t, async (...args) => {
		const response = relay.request(...args);
		if (pending && args[2] === 'sync' && args[0] === remote) {
			pending = false;
			await page.evaluate(() => {
				window.current.event_id = '$later';
			});
		}
		return response;
	});
	await openHistory(page);
	const event = await page.evaluate(() => window.sendHistory('initial'));
	relay.release();
	pending = true;
	assert.equal(
		await page.evaluate(async (event) => {
			window.current = event;
			return window.other.decrypt(event.room_id, event);
		}, event),
		'private-text-initial',
	);
	assert.equal(await readHistory(page, event), 'private-text-initial');
	await assert.rejects(readHistory(page, { ...event, event_id: '$later' }), /replay/i);
});

async function missingReason(page, event) {
	return page.evaluate(async (event) => {
		try {
			await window.other.decrypt(event.room_id, event);
		} catch (error) {
			if (!error.reason) throw error;
			return error.reason;
		}
		throw new Error('Expected the key to be missing');
	}, event);
}

test('History gap: an empty restore explains older events only, then late delivery decrypts the whole session', async (t) => {
	const relay = directory({ failFirstSend: false });
	let lookups = 0;
	const page = await openBrowser(t, (...args) => {
		if (args[2] === 'restoreSession') lookups++;
		return relay.request(...args);
	});
	await openHistory(page);
	const first = await page.evaluate(() => window.sendHistory('old'));
	const second = await page.evaluate(() => window.sendHistory('second'));
	assert.equal(first.content.session_id, second.content.session_id);
	assert.equal(await missingReason(page, first), 'delayed');
	await page.evaluate(async () => {
		await window.other.setupRecovery();
		await window.other.restore();
	});
	const recent = { ...second, origin_server_ts: await page.evaluate(() => Date.now()) };
	assert.equal(await missingReason(page, recent), 'delayed');
	assert.equal(await missingReason(page, first), 'not-backed-up');
	assert.equal(await missingReason(page, first), 'not-backed-up');
	assert.equal(lookups, 1);
	relay.release();
	assert.equal(await readHistory(page, first), 'private-text-old');
	assert.equal(await readHistory(page, recent), 'private-text-second');
});

test('History gap: only a committed identity reset explains older missing keys, including after reload', async (t) => {
	const relay = directory({ failFirstSend: false });
	let cancel = true;
	const page = await openBrowser(t, (...args) => {
		if (cancel && args[2] === 'resetIdentity') throw new Error('Step-up cancelled');
		return relay.request(...args);
	});
	await openHistory(page);
	const event = await page.evaluate(() => window.sendHistory('old'));
	await assert.rejects(
		page.evaluate(() => window.resetDevice(window.other)),
		/Step-up cancelled/,
	);
	assert.equal(await missingReason(page, event), 'delayed');
	cancel = false;
	await page.evaluate(() => window.resetDevice(window.other));
	assert.equal(await missingReason(page, event), 'before-reset');
	await page.reload();
	await openHistory(page);
	assert.equal(await missingReason(page, event), 'before-reset');
	const recent = { ...event, event_id: '$recent', origin_server_ts: await page.evaluate(() => Date.now()) };
	assert.equal(await missingReason(page, recent), 'delayed');
});

test('a later ratchet reports incomplete history even with an active sibling and accepts the earlier key later', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	await openHistory(page);
	const first = await page.evaluate(() => window.sendHistory('old'));
	const next = await page.evaluate(() => window.sendHistory('new'));
	assert.equal(first.content.session_id, next.content.session_id);
	const reason = await page.evaluate(
		async ({ first, user }) => {
			const sibling = await window.openHistoryDevice(user, 'NEXT');
			const { fingerprint } = (await sibling.devices()).devices.find((d) => d.deviceId === 'NEXT');
			await window.other.approve('NEXT', fingerprint);
			await sibling.sync();
			const item = JSON.parse(await window.owner.machine.exportRoomKeys(() => true)).find(
				({ session_id }) => session_id === first.content.session_id,
			);
			// Share a genuine Megolm export starting at message one, not the original session start.
			const bytes = Uint8Array.from(atob(item.session_key), (c) => c.charCodeAt(0));
			const last = await crypto.subtle.importKey('raw', bytes.slice(101, 133), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
			bytes.set(new Uint8Array(await crypto.subtle.sign('HMAC', last, new Uint8Array([3]))), 101);
			new DataView(bytes.buffer).setUint32(1, 1);
			item.session_key = btoa(String.fromCharCode(...bytes)).replace(/=+$/, '');
			const result = await window.other.machine.importExportedRoomKeys(JSON.stringify([item]), () => undefined);
			if (result.importedCount !== 1) throw new Error('Expected the later session to import');
			try {
				await window.other.decrypt(first.room_id, first);
			} catch (error) {
				return error.reason;
			}
		},
		{ first, user: remote },
	);
	assert.equal(reason, 'history');
	assert.equal(await readHistory(page, next), 'private-text-new');
	relay.release();
	assert.equal(await readHistory(page, first), 'private-text-old');
});

test('M08: a fresh profile restores keys and detects index reuse from its first validated observation', async (t) => {
	const relay = directory({ failFirstSend: false });
	const first = await openBrowser(t, relay.request);
	await openHistory(first);
	const event = await first.evaluate(() => window.sendHistory('recover'));
	relay.release();
	assert.equal(await readHistory(first, event), 'private-text-recover');
	const recovery = await first.evaluate(async () => {
		const key = await window.other.setupRecovery();
		await window.other.backup();
		await window.other.close();
		return key;
	});
	const fresh = await openBrowser(t, relay.request);
	await fresh.evaluate(
		async ({ user, key }) => {
			const { MatrixDevice } = await import('/device.js');
			window.other = await MatrixDevice.open(user, 'NEW', (op, body) => window.relay(user, 'NEW', op, body));
			await window.other.publish();
			await window.other.recover(key);
		},
		{ user: remote, key: recovery },
	);
	assert.equal(await readHistory(fresh, event), 'private-text-recover');
	await assert.rejects(readHistory(fresh, { ...event, event_id: '$reuse' }), /replay/i);
	assert.equal(await readHistory(fresh, event), 'private-text-recover');
});

test('M08: a restored sender snapshot produces distinct valid ciphertext at the same ratchet index', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	await openHistory(page);
	await page.evaluate(() => window.sendHistory('initial'));
	relay.release();
	const snapshot = await page.context().storageState({ indexedDB: true });
	const alternate = await openBrowser(t, relay.request, snapshot);
	await openHistory(alternate, [local, remote], false);
	const first = await page.evaluate(() => window.sendHistory('first'));
	const duplicate = await alternate.evaluate(() => window.sendHistory('duplicate'));
	assert.equal(first.content.session_id, duplicate.content.session_id);
	assert.notEqual(first.content.ciphertext, duplicate.content.ciphertext);
	assert.equal(await readHistory(page, first), 'private-text-first');
	await assert.rejects(readHistory(page, duplicate), /replay/i);
	assert.equal(await readHistory(page, first), 'private-text-first');
});

test('M08: reject mismatched sender and device bindings before recording an index', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	await openHistory(page);
	const event = await page.evaluate(() => window.sendHistory('valid'));
	relay.release();
	const invalid = { ...event, event_id: '$invalid' };
	await assert.rejects(readHistory(page, { ...invalid, sender: remote }));
	const otherCurve = await page.evaluate(() => window.other.machine.identityKeys.curve25519.toBase64());
	for (const fields of [{ device_id: 'OTHER' }, { sender_key: otherCurve }]) {
		await assert.rejects(readHistory(page, { ...invalid, content: { ...event.content, ...fields } }), /sender/i);
	}
	const content = { ...event.content };
	delete content.sender_key;
	delete content.device_id;
	assert.equal(await readHistory(page, { ...event, content }), 'private-text-valid');
	assert.equal(await readHistory(page, event), 'private-text-valid');
});

test('M08: Rust discards an Olm room key under a different sender or addressed to another recipient', async (t) => {
	const relay = directory({ failFirstSend: false });
	let forThird;
	const page = await openBrowser(t, (user, device, op, body) => {
		const result = relay.request(user, device, op, body);
		if (op === 'sync' && user === remote) {
			const [wrongSender, wrongRecipient] = result.to_device.events;
			if (wrongSender) wrongSender.sender = third;
			if (wrongRecipient) {
				const [address] = Object.keys(wrongRecipient.content.ciphertext);
				wrongRecipient.content.ciphertext = { [address]: forThird };
			}
		}
		if (op === 'send' && body.messages[third]) [forThird] = Object.values(body.messages[third].WEB.ciphertext);
		return result;
	});
	const users = [local, remote, third];
	await openHistory(page, users);
	const [sender, recipient] = await page.evaluate(
		async (users) => [await window.sendHistory('sender'), await window.sendHistory('recipient', users, undefined, 'joined')],
		users,
	);
	relay.release();
	await assert.rejects(readHistory(page, sender), /Waiting for Matrix room key/);
	await assert.rejects(readHistory(page, recipient), /Waiting for Matrix room key/);
	assert.equal(await readHistory(page, recipient, 'invitee'), 'private-text-recipient');
});

test('M11: a delayed device response cannot acknowledge a newer change on failure and restart', { timeout: 30000 }, async (t) => {
	const relay = directory({ failFirstSend: false });
	const started = Promise.withResolvers();
	const resume = Promise.withResolvers();
	const interrupted = Promise.withResolvers();
	const offline = Promise.withResolvers();
	let lookups = 0;
	let changed = false;
	const page = await openBrowser(t, async (user, device, op, body) => {
		const result = relay.request(user, device, op, body);
		if (user === local && op === 'sync') {
			result.device_lists.changed = changed ? [remote] : [];
			changed = false;
		}
		if (user === local && op === 'query' && body.device_keys[remote]) {
			switch (++lookups) {
				case 1:
					started.resolve();
					await resume.promise;
					break;
				case 2:
					throw new Error('Follow-up unavailable');
				case 3:
					delete result.device_keys[remote];
					break;
				case 4:
					result.device_keys[remote].NEXT.keys['ed25519:NEXT'] = result.device_keys[remote].WEB.keys['ed25519:WEB'];
					break;
				case 5:
					interrupted.resolve();
					await offline.promise;
					break;
			}
		}
		return result;
	});
	const open = () => openHistory(page, [local, remote], false);
	await open();
	const old = page.evaluate((users) => window.owner.inspectRoom(users), [local, remote]);
	await started.promise;
	await page.evaluate(async (user) => {
		const sibling = await window.openHistoryDevice(user, 'NEXT');
		const { fingerprint } = (await sibling.devices()).devices.find((d) => d.deviceId === 'NEXT');
		await window.other.approve('NEXT', fingerprint);
		window.followUp = window.owner.sync().then(
			() => '',
			(error) => error.message,
		);
	}, remote);
	changed = true;
	resume.resolve();
	assert.deepEqual(
		(await old).devices.filter((d) => d.userId === remote).map((d) => d.deviceId),
		['WEB'],
	);
	assert.match(await page.evaluate(() => window.followUp), /Follow-up unavailable/);
	await page.reload();
	await open();
	await assert.rejects(
		page.evaluate(() => window.owner.sync()),
		/incomplete/i,
	);
	await page.reload();
	await open();
	await assert.rejects(
		page.evaluate(() => window.owner.sync()),
		/Unaccepted Matrix device keys/,
	);
	await page.reload();
	await open();
	await page.evaluate(() => {
		window.inflight = window.owner.sync();
	});
	await interrupted.promise;
	await page.reload();
	offline.resolve();
	await open();
	await page.evaluate(() => window.owner.sync());
	const ids = await page.evaluate(async (user) => {
		const { UserId } = await import('/device.js');
		const known = await window.owner.machine.getUserDevices(new UserId(user));
		return known
			.devices()
			.map((d) => d.deviceId.toString())
			.sort();
	}, remote);
	assert.deepEqual(ids, ['NEXT', 'WEB']);
	await page.evaluate(() => window.owner.sync());
	assert.equal(lookups, 6, 'completed changes should not cause an idle polling loop');
});

for (const loss of ['private signing keys', 'sibling signing keys', 'publication marker']) {
	test(`Local keys: recover from lost ${loss} without replacing the account`, async (t) => {
		const relay = directory({ failFirstSend: false });
		const changes = [];
		const page = await openBrowser(t, (user, device, op, body) => {
			if (user === local && ['signing', 'signatures', 'resetIdentity'].includes(op)) changes.push(op);
			return relay.request(user, device, op, body);
		});
		await openHistory(page);
		const id = loss === 'sibling signing keys' ? 'SECOND' : 'WEB';
		const original = await page.evaluate(
			async ({ id, local }) => {
				window.savedKey = await window.owner.setupRecovery();
				await window.owner.backup();
				if (id !== 'WEB') {
					await window.owner.close();
					window.owner = await window.openHistoryDevice(local, id);
					await window.owner.recover(window.savedKey);
					await window.owner.sync();
				}
				const { devices } = await window.owner.devices();
				await window.owner.close();
				return devices.find(({ deviceId }) => deviceId === id).fingerprint;
			},
			{ id, local },
		);
		changes.length = 0;
		await page.evaluate(
			async ({ store, loss }) => {
				localStorage.removeItem(`${store}:signed`);
				if (loss === 'publication marker') return;
				await new Promise((resolve, reject) => {
					const open = indexedDB.open(`${store}::matrix-sdk-crypto`);
					open.onerror = () => reject(open.error);
					open.onsuccess = () => {
						const db = open.result;
						const tx = db.transaction('core', 'readwrite');
						tx.objectStore('core').delete('private_identity');
						tx.onabort = () => reject(tx.error);
						tx.oncomplete = () => resolve();
						db.close();
					};
				});
			},
			{ store: `rc-matrix:${JSON.stringify([local, id])}`, loss },
		);
		await page.evaluate(
			async ({ local, id }) => {
				window.owner = await window.openHistoryDevice(local, id);
			},
			{ local, id },
		);
		const status = () => page.evaluate(() => window.owner.devices());
		if (loss !== 'publication marker') {
			assert.equal((await status()).canSign, false);
			await assert.rejects(
				page.evaluate(() => window.sendHistory('paused')),
				/Missing Matrix signing keys/,
			);
			await assert.rejects(page.evaluate(() => window.owner.recover('incorrect')));
			assert.equal((await status()).canSign, false);
			await page.evaluate(() => window.owner.recover(window.savedKey));
		}
		const restored = await status();
		assert.equal(restored.canSign, true);
		assert.equal(restored.devices.find(({ deviceId }) => deviceId === id).fingerprint, original);
		const event = await page.evaluate(() => window.sendHistory('restored'));
		relay.release();
		assert.equal(await readHistory(page, event), 'private-text-restored');
		assert.deepEqual(changes, []);
	});
}

test('Matrix DM: Rust WASM self-signing, delayed Olm, transaction retry, Megolm rotation, reload and fail-closed routing', async (t) => {
	const relay = directory();
	let denyClaim = true;
	let interrupted = false;
	const page = await openBrowser(t, (user, device, op, body) => {
		if (op === 'signatures' && !interrupted) {
			interrupted = true;
			throw new Error('Interrupted first login');
		}
		if (op === 'claim' && denyClaim) return { failures: {}, one_time_keys: {} };
		return relay.request(user, device, op, body);
	});
	const open = () =>
		page.evaluate(async () => {
			const { MatrixDevice, MissingRoomKeyError } = await import('/device.js');
			const users = ['@admin:rc1', '@alice:hs1'];
			const [admin, alice] = await Promise.all(
				users.map((user, i) => {
					const device = i ? 'ALICE' : 'RC00112233445566778899001122334455';
					return MatrixDevice.open(user, device, (op, body) => window.relay(user, device, op, body));
				}),
			);
			await admin.sync();
			await alice.sync();
			window.dm = { users, admin, alice, room: '!dm:hs1', MissingRoomKeyError };
		});
	await assert.rejects(open(), /Interrupted first login/);
	await page.reload();
	await open();
	relay.assertSigned();
	await assert.rejects(
		page.evaluate(() => window.dm.admin.encrypt(window.dm.room, window.dm.users, 'private-text-no-session')),
		/No signed one-time key/,
	);
	denyClaim = false;
	await assert.rejects(
		page.evaluate(() =>
			window.dm.admin.encrypt(window.dm.room, window.dm.users, 'private-text-retry', {
				algorithm: 'm.megolm.v1.aes-sha2',
				rotation_period_msgs: 1,
			}),
		),
		/Temporary delivery failure/,
	);
	await page.reload();
	await open();
	const first = await page.evaluate(async () => {
		const { users, admin, alice, room, MissingRoomKeyError } = window.dm;
		const config = { algorithm: 'm.megolm.v1.aes-sha2', rotation_period_msgs: 1 };
		const [one, two] = await Promise.all(['one', 'two'].map((suffix) => admin.encrypt(room, users, `private-text-${suffix}`, config)));
		if (!one.session_id || one.session_id === two.session_id) throw new Error('Did not rotate the outbound session');
		const event = { type: 'm.room.encrypted', content: one, sender: users[0], event_id: '$one', origin_server_ts: Date.now() };
		if ((await admin.decrypt(room, event)) !== 'private-text-one') throw new Error('Local echo failed');
		try {
			await alice.decrypt(room, event);
			throw new Error('Decrypted without a key');
		} catch (error) {
			if (!(error instanceof MissingRoomKeyError)) throw error;
		}
		return event;
	});
	assert.equal(first.content.algorithm, 'm.megolm.v1.aes-sha2');
	assert(first.content.ciphertext && !JSON.stringify(first).includes('private-text-'));
	relay.release();
	const reply = await page.evaluate(async (event) => {
		const { users, admin, alice, room } = window.dm;
		if ((await alice.decrypt(room, event)) !== 'private-text-one') throw new Error('Delayed key failed');
		const content = await alice.encrypt(room, users, 'private-text-reply');
		const reply = { type: 'm.room.encrypted', content, sender: users[1], event_id: '$reply', origin_server_ts: Date.now() };
		if ((await admin.decrypt(room, reply)) !== 'private-text-reply') throw new Error('Reply failed');
		admin.close();
		alice.close();
		return reply;
	}, first);
	await page.reload();
	await open();
	await page.evaluate(
		async ({ first, reply }) => {
			const { admin, alice, room } = window.dm;
			if ((await alice.decrypt(room, first)) !== 'private-text-one') throw new Error('Lost original history');
			if ((await admin.decrypt(room, reply)) !== 'private-text-reply') throw new Error('Lost reply history');
		},
		{ first, reply },
	);
	await assert.rejects(
		page.evaluate((event) => window.dm.alice.decrypt('!other:hs1', event), first),
		/Waiting for Matrix room key/,
	);
	await assert.rejects(page.evaluate((event) => window.dm.alice.decrypt(window.dm.room, { ...event, sender: window.dm.users[1] }), first));
	await assert.rejects(
		page.evaluate(() => window.dm.admin.encrypt(window.dm.room, window.dm.users, 'private-text-unknown', { algorithm: 'unknown' })),
	);
	await assert.rejects(page.evaluate((event) => window.dm.alice.decrypt(window.dm.room, { ...event, type: 'm.room.message' }), first));
	await assert.rejects(
		page.evaluate(({ content }) => window.dm.alice.decrypt(window.dm.room, { content, type: 'm.room.encrypted' }), first),
	);
	relay.replaceIdentity();
	await assert.rejects(
		page.evaluate(() => window.dm.admin.encrypt(window.dm.room, window.dm.users, 'private-text-changed')),
		/Unaccepted Matrix device keys|Expected one accepted Matrix peer device|Matrix device identity changed/,
	);
	await page.route('**/*.wasm', (route) => route.abort());
	await page.reload();
	const failed = page.waitForEvent('requestfailed', (request) => request.url().endsWith('.wasm'));
	await assert.rejects(open(), /Failed to fetch|Load failed|NetworkError when attempting to fetch resource/);
	assert.ok((await failed).failure());
});

test('Matrix private channel: Rust WASM membership rotation, exclusion, room-scoped queries and device pins', async (t) => {
	const relay = directory({ failFirstSend: false });
	const a = '@admin:rc1';
	const b = '@alice:hs1';
	const c = '@bob:hs1';
	const all = [a, b, c];
	const pair = [a, b];
	const room = '!private:hs1';
	const other = '!second:hs1';
	let authorized = all;
	let fault;
	const page = await openBrowser(t, (user, device, op, body) => {
		if (op === 'query' || op === 'claim' || op === 'send') {
			for (const target of Object.keys(body.device_keys ?? body.one_time_keys ?? body.messages)) {
				assert(authorized.includes(target), `${op} outside active room: ${target}`);
			}
		}
		if (op === 'send') assert(!fault, 'Shared a room key despite a required device failure');
		const response = relay.request(user, device, op, body);
		if (op === 'sync') response.device_lists.changed = all;
		if (op === 'query' && response.device_keys[c]) {
			if (fault === 'missing') delete response.device_keys[c];
			if (fault === 'changed') response.device_keys[c].BOB.keys['ed25519:BOB'] = response.device_keys[b].ALICE.keys['ed25519:ALICE'];
		}
		if (op === 'claim' && fault === 'bad-signature' && response.one_time_keys[c]) {
			const [key] = Object.values(response.one_time_keys[c].BOB);
			key.signatures[c]['ed25519:BOB'] = 'invalid';
		}
		return response;
	});
	const open = () =>
		page.evaluate(async (users) => {
			const { MatrixDevice, MissingRoomKeyError } = await import('/device.js');
			window.devices = {};
			window.MissingRoomKeyError = MissingRoomKeyError;
			for (const [i, user] of users.entries()) {
				const device = ['ADMIN', 'ALICE', 'BOB'][i];
				window.devices[user] = await MatrixDevice.open(user, device, (op, body) => window.relay(user, device, op, body));
				await window.devices[user].sync();
			}
		}, all);
	const send = async (sender, peers, epoch, id, roomId = room) => {
		authorized = peers;
		const content = await page.evaluate(
			({ sender, roomId, peers, epoch, id }) => window.devices[sender].encrypt(roomId, peers, `private-text-${id}`, undefined, epoch),
			{ sender, roomId, peers, epoch, id },
		);
		assert(content.session_id && content.ciphertext && !JSON.stringify(content).includes('private-text-'));
		return { type: 'm.room.encrypted', content, sender, event_id: `$${id}`, room_id: roomId, origin_server_ts: Date.now() };
	};
	const read = async (user, event) => {
		const text = await page.evaluate(({ user, event }) => window.devices[user].decrypt(event.room_id, event), { user, event });
		assert.equal(text, `private-text-${event.event_id.slice(1)}`);
	};
	const cannotDecrypt = async (user, event) => {
		await page.evaluate(
			async ({ user, event }) => {
				const device = window.devices[user];
				await device.sync();
				try {
					await device.decrypt(event.room_id, event, false);
				} catch (error) {
					if (error instanceof window.MissingRoomKeyError) return;
					throw error;
				}
				throw new Error('A device outside this epoch decrypted supplied ciphertext');
			},
			{ user, event },
		);
	};
	await open();
	const first = await send(a, pair, '1'.repeat(64), 'first');
	relay.release();
	await read(b, first);
	await read(a, await send(b, pair, '1'.repeat(64), 'reply'));
	await assert.rejects(send(a, all, undefined, 'not-a-dm'), /two joined users/);
	const epoch = '2'.repeat(64);
	const joined = await send(a, all, epoch, 'joined');
	assert.notEqual(joined.content.session_id, first.content.session_id);
	await read(b, joined);
	await read(c, joined);
	await cannotDecrypt(c, first);
	const another = await send(a, [a, c], '3'.repeat(64), 'another', other);
	await read(c, another);
	await page.reload();
	authorized = all;
	await open();
	await read(c, joined);
	const unchanged = await send(a, all, epoch, 'same');
	assert.equal(unchanged.content.session_id, joined.content.session_id, 'lost room epoch across reload');
	await read(c, unchanged);
	const rejoined = await send(a, all, '4'.repeat(64), 'rejoined');
	assert.notEqual(rejoined.content.session_id, joined.content.session_id, 'same users but new membership event');
	await read(b, rejoined);
	await read(c, rejoined);
	const removed = await send(a, pair, '5'.repeat(64), 'removed');
	assert.notEqual(removed.content.session_id, rejoined.content.session_id);
	await read(b, removed);
	authorized = [a, c];
	await cannotDecrypt(c, removed);
	await read(c, rejoined);
	const continued = await send(a, [a, c], '3'.repeat(64), 'continued', other);
	assert.equal(continued.content.session_id, another.content.session_id);
	await read(c, continued);
	await read(b, await send(a, pair, undefined, 'dm', '!dm:hs1'));
	await read(a, await send(a, [a], '6'.repeat(64), 'alone'));
	await assert.rejects(send(a, [a, a], undefined, 'duplicate'), /joined users/);
	await assert.rejects(send(a, [b, c], epoch, 'absent'), /joined users/);
	await assert.rejects(send(a, all, '', 'empty'), /membership/);
	fault = 'missing';
	await assert.rejects(send(a, all, epoch, 'missing'), /advertised Matrix peer device/);
	fault = 'bad-signature';
	await assert.rejects(send(b, all, epoch, 'invalid-key'), /session|signed one-time key/i);
	fault = 'changed';
	await assert.rejects(
		send(a, all, epoch, 'changed'),
		/Unaccepted Matrix device keys|Expected one accepted Matrix peer device|Matrix device identity changed/,
	);
});

test('Channel enrollment: an interrupted first login gets no keys until signing completes and the sender rotates', async (t) => {
	const relay = directory({ failFirstSend: false });
	const users = [local, remote, third];
	const claims = [];
	const shares = [];
	let interrupted = true;
	let absent = false;
	const page = await openBrowser(t, (user, device, op, body) => {
		if (user === third && interrupted && op === 'signatures') {
			assert(body.signing && body.signatures[third].WEB);
			throw new Error('interrupted enrollment');
		}
		if (user === local && op === 'claim') claims.push(...Object.keys(body.one_time_keys));
		if (user === local && op === 'send') shares.push(...Object.keys(body.messages));
		const result = relay.request(user, device, op, body);
		if (user === local && op === 'query' && absent && result.device_keys[third]) {
			delete result.master_keys[third];
			delete result.self_signing_keys[third];
			result.device_keys[third] = {};
		}
		return result;
	});
	await openHistory(page);
	const original = await page.evaluate(() => window.sendHistory('initial', undefined, undefined, 'initial-channel'));
	relay.release();
	assert.equal(await readHistory(page, original), 'private-text-initial');
	shares.length = 0;
	await page.evaluate(async (user) => {
		const { MatrixDevice } = await import('/device.js');
		window.invitee = await MatrixDevice.open(user, 'WEB', (op, body) => window.relay(user, 'WEB', op, body));
	}, third);
	await assert.rejects(
		page.evaluate(() => window.invitee.publish()),
		/interrupted enrollment/,
	);
	const send = (id, audience = 'a'.repeat(64)) =>
		page.evaluate(({ id, users, audience }) => window.sendHistory(id, users, undefined, 'channel', audience), { id, users, audience });
	await assert.rejects(
		page.evaluate(([me, , peer]) => window.sendHistory('dm', [me, peer]), users),
		/not signed/,
	);
	await assert.rejects(
		page.evaluate(([me, , peer]) => window.sendHistory('alone', [me, peer], undefined, 'channel'), users),
		/not signed/,
	);
	absent = true;
	const empty = await send('before-upload');
	absent = false;
	const first = await send('during');
	assert.notEqual(first.content.session_id, original.content.session_id);
	assert.equal(await readHistory(page, empty), 'private-text-before-upload');
	assert.equal(await readHistory(page, first), 'private-text-during');
	assert.deepEqual(claims, [remote]);
	assert.deepEqual(shares, [remote]);
	const pin = `rc-matrix:${JSON.stringify([local, 'WEB'])}:trust:${third}`;
	assert.equal(await page.evaluate((key) => localStorage.getItem(key), pin), null);
	const next = await send('still-away');
	assert.equal(next.content.session_id, first.content.session_id);
	assert.equal(await readHistory(page, next), 'private-text-still-away');
	interrupted = false;
	await page.evaluate(() => window.invitee.publish());
	const joined = await send('back');
	assert.notEqual(joined.content.session_id, first.content.session_id);
	assert.deepEqual(shares.slice(1).sort(), [remote, third].sort());
	assert.equal(await readHistory(page, joined), 'private-text-back');
	assert.equal(await readHistory(page, joined, 'invitee'), 'private-text-back');
	await assert.rejects(readHistory(page, first, 'invitee'), /key|session/i);
	absent = true;
	await assert.rejects(send('lost-identity', 'b'.repeat(64)), /identity changed|Missing advertised/);
	assert.equal(shares.length, 3);
});

test('Concurrent cold senders can send again after exchanging their first room keys with a silent third member', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	const users = [local, remote, third];
	await openHistory(page, users);
	const round = (turn) =>
		page.evaluate(
			async ({ users, roomId, turn }) => {
				const devices = [window.owner, window.other];
				return Promise.all(
					devices.map(async (device, i) => ({
						type: 'm.room.encrypted',
						event_id: `$${turn}-${i}`,
						room_id: roomId,
						sender: users[i],
						origin_server_ts: Date.now(),
						content: await device.encrypt(roomId, users, `private-text-${turn}-${i}`, undefined, 'a'.repeat(64), 'b'.repeat(64)),
					})),
				);
			},
			{ users, roomId, turn },
		);
	const first = await round(1);
	relay.release();
	for (const turn of [1, 2, 3]) {
		const events = turn === 1 ? first : await round(turn);
		await page.evaluate(() => Promise.all([window.owner.sync(), window.other.sync(), window.invitee.sync()]));
		for (const [i, event] of events.entries()) {
			if (turn > 1) assert.equal(event.content.session_id, first[i].content.session_id);
			for (const peer of [i === 0 ? 'other' : 'owner', 'invitee']) {
				assert.equal(await readHistory(page, event, peer), `private-text-${turn}-${i}`);
			}
		}
	}
});

test('An incremental key share cannot authorize an incomplete replacement Megolm session', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	const users = [local, remote, third];
	await openHistory(page, users);
	const send = (id) => page.evaluate(({ id, users }) => window.sendHistory(id, users, undefined, 'channel'), { id, users });
	const first = await send('full');
	relay.release();
	// Model an independent Rust rotation with only one of the two required shares returned.
	await page.evaluate(
		async ({ roomId, remote }) => {
			const { RoomId, UserId } = await import('/device.js');
			const { machine } = window.owner;
			await machine.invalidateGroupSession(new RoomId(roomId));
			const share = machine.shareRoomKey.bind(machine);
			machine.shareRoomKey = (room, _users, config) => {
				delete machine.shareRoomKey;
				return share(room, [new UserId(remote)], config);
			};
		},
		{ roomId, remote },
	);
	await assert.rejects(send('partial'), /Incomplete Matrix room key distribution/);
	const fresh = await send('recovered');
	assert.notEqual(fresh.content.session_id, first.content.session_id);
	assert.equal(await readHistory(page, fresh, 'invitee'), 'private-text-recovered');
});

test('A large private channel delivers each key once and excludes a removed device', async (t) => {
	const relay = directory({ failFirstSend: false });
	const delivered = [];
	let batches = 0;
	const page = await openBrowser(t, (user, device, op, body) => {
		const response = relay.request(user, device, op, body);
		if (op === 'send') {
			batches++;
			delivered.push(...Object.keys(body.messages));
		}
		return response;
	});
	const users = Array.from({ length: 129 }, (_, index) => `@user${index}:hs1`);
	await page.evaluate(async (users) => {
		const { MatrixDevice } = await import('/device.js');
		window.devices = {};
		for (let i = 0; i < users.length; i += 8) {
			await Promise.all(
				users.slice(i, i + 8).map(async (user) => {
					const device = await MatrixDevice.open(user, 'WEB', (op, body) => window.relay(user, 'WEB', op, body));
					await device.sync();
					window.devices[user] = device;
				}),
			);
		}
	}, users);
	const send = async (peers, revision) => {
		const start = performance.now();
		const content = await page.evaluate(
			({ peers, revision }) =>
				window.devices[peers[0]].encrypt('!scale:hs1', peers, `private-text-${revision}`, undefined, revision.repeat(64)),
			{ peers, revision },
		);
		t.diagnostic(`${peers.length} devices: ${batches} Olm batches, ${Math.round(performance.now() - start)} ms to encrypt`);
		assert.deepEqual(delivered.sort(), peers.slice(1).sort());
		if (revision === 'a') relay.release();
		const event = { type: 'm.room.encrypted', content, sender: users[0], origin_server_ts: Date.now(), event_id: `$${revision}` };
		const text = await page.evaluate(({ recipient, event }) => window.devices[recipient].decrypt('!scale:hs1', event), {
			recipient: peers.at(-1),
			event,
		});
		assert.equal(text, `private-text-${revision}`);
		delivered.length = 0;
		batches = 0;
		return content.session_id;
	};
	const first = await send(users, 'a');
	assert.notEqual(await send(users.slice(0, -1), 'b'), first);
});

test('A missed membership or history transition rotates Megolm even with identical recipients', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	const start = Date.now();
	await page.clock.setFixedTime(new Date(start));
	await page.exposeFunction('advance', () => page.clock.setFixedTime(new Date(start + 20)));
	const sessions = await page.evaluate(async () => {
		const { MatrixDevice } = await import('/device.js');
		const users = ['@a:rc1', '@b:hs1'];
		const [a, b] = await Promise.all(users.map((u) => MatrixDevice.open(u, 'WEB', (op, body) => window.relay(u, 'WEB', op, body))));
		await Promise.all([a.publish(), b.publish()]);
		const send = async (version) =>
			(await a.encrypt('!dm:hs1', users, 'private-text-epoch', undefined, undefined, version.repeat(64))).session_id;
		const active = [await send('a'), await send('a'), await send('b')];
		const config = { algorithm: 'm.megolm.v1.aes-sha2', rotation_period_ms: 10 };
		const shortLived = async () => (await a.encrypt('!dm:hs1', users, 'private-text-age', config, undefined, 'b'.repeat(64))).session_id;
		const first = await shortLived();
		await window.advance();
		return [...active, first, await shortLived()];
	});
	assert.equal(sessions[0], sessions[1]);
	assert.notEqual(sessions[1], sessions[2]);
	assert.notEqual(sessions[2], sessions[3], 'rotation rules changed');
	assert.notEqual(sessions[3], sessions[4], 'time limit elapsed');
});

test('Rust offline: logout retries enrollment, a sole offline recipient gets a room key, and a fresh login reads the message', async (t) => {
	const relay = directory({ failFirstSend: false });
	let offline = true;
	const page = await openBrowser(t, (user, device, op, body) => {
		if (offline && op === 'putDehydratedDevice') throw new Error('Offline');
		return relay.request(user, device, op, body);
	});
	await openHistory(page);
	await page.evaluate(async () => {
		window.savedCode = await window.other.setupRecovery();
	});
	const logoutStatus = () => page.evaluate(() => window.other.devices('logout'));
	await assert.rejects(
		page.evaluate(() => window.other.backup()),
		/Offline/,
	);
	assert.equal((await logoutStatus()).offlineDelivery, 'unavailable');
	offline = false;
	const refreshed = await logoutStatus();
	assert.equal(refreshed.offlineDelivery, 'ready');
	assert.equal(refreshed.backupState.pending, false, 'a successful retry must clear the failed delivery job');
	await page.evaluate(() => window.other.close(true));
	relay.signOut(remote, 'WEB');
	const event = await page.evaluate(() => window.sendHistory('signed-out'));
	await page.evaluate(async (user) => {
		window.other = await window.openHistoryDevice(user, 'FRESH');
		await window.other.recover(window.savedCode);
	}, remote);
	assert.equal(await readHistory(page, event), 'private-text-signed-out');
	assert.equal((await logoutStatus()).offlineDelivery, 'ready');
});

test(
	'Recovery restart: retry an interrupted import on the same device, review only abandoned approvals on a new one',
	{ timeout: 30000 },
	async (t) => {
		const relay = directory({ failFirstSend: false });
		let blocked = true;
		const retried = Promise.withResolvers();
		const page = await openBrowser(t, (...args) => {
			if (args[1] === 'CRASH' && args[2] === 'restoreKeys') {
				if (blocked) throw new Error('transfer interrupted');
				retried.resolve();
			}
			return relay.request(...args);
		});
		await openHistory(page);
		await page.evaluate(async (user) => {
			window.key = await window.owner.setupRecovery();
			window.crashed = await window.openHistoryDevice(user, 'CRASH');
		}, local);
		await assert.rejects(
			page.evaluate(() => window.crashed.recover(window.key)),
			/transfer interrupted/,
		);
		await page.evaluate(() => window.crashed.close());
		const state = await page.evaluate(async (user) => {
			window.replacement = await window.openHistoryDevice(user, 'NEW');
			await window.replacement.recover(window.key);
			return window.replacement.devices();
		}, local);
		assert.deepEqual(
			state.devices.filter((d) => d.interruptedRecovery).map((d) => d.deviceId),
			['CRASH'],
		);
		assert.equal(relay.status(local, 'CRASH'), 'active');
		await page.evaluate(async (user) => {
			window.crashed = await window.openHistoryDevice(user, 'CRASH');
		}, local);
		const waiting = await page.evaluate(() => window.crashed.devices());
		assert.equal(waiting.backupState.restorePending, true);
		assert.equal(
			waiting.devices.some((d) => d.interruptedRecovery),
			false,
		);
		blocked = false;
		await retried.promise;
		const finished = await page.evaluate(() => window.crashed.devices());
		assert.equal(finished.backupState.restorePending, undefined);
		assert.equal(
			(await page.evaluate(() => window.replacement.devices())).devices.some((d) => d.interruptedRecovery),
			false,
		);
	},
);

test(
	'Fresh browser signs itself with recovery, reads history after signer loss, then transfers to its sibling',
	{ timeout: 30000 },
	async (t) => {
		const relay = directory({ failFirstSend: false });
		const failed = Promise.withResolvers();
		const retried = Promise.withResolvers();
		let offline = false;
		const page = await openBrowser(t, (...args) => {
			const group = args[2] === 'backupKeys' && args[3].rooms['!channel:hs1'];
			if (offline && group) {
				failed.resolve();
				throw new Error('Backup offline');
			}
			const response = relay.request(...args);
			if (group) retried.resolve();
			return response;
		});
		const user = '@owner:rc1';
		await page.evaluate(async (user) => {
			const { MatrixDevice } = await import('/device.js');
			window.openDevice = async (id, u = user) => {
				const d = await MatrixDevice.open(u, id, (op, body) => window.relay(u, id, op, body));
				await d.publish();
				return d;
			};
			const alice = '@alice:hs1';
			const a = await window.openDevice('A');
			await window.openDevice('ALICE', alice);
			window.a = a;
			window.send = async (rid) => ({
				room_id: rid,
				event_id: `$${rid}`,
				origin_server_ts: Date.now(),
				sender: user,
				type: 'm.room.encrypted',
				content: await a.encrypt(rid, [user, alice], `private-text-${rid}`, undefined, rid === '!dm:hs1' ? undefined : 'a'.repeat(64)),
			});
			window.old = await window.send('!dm:hs1');
			window.recovery = await a.setupRecovery();
		}, user);
		offline = true;
		await page.evaluate(async () => {
			window.group = await window.send('!channel:hs1');
			await window.a.devices();
		});
		await failed.promise;
		offline = false;
		await retried.promise;
		const coverage = await page.evaluate(async () => (await window.a.devices()).backupState);
		assert(coverage.total >= 2);
		assert.equal(coverage.total, coverage.backedUp);
		await page.evaluate(async () => {
			window.a.close();
			window.b = await window.openDevice('B');
		});
		await assert.rejects(page.evaluate(() => window.b.recover('not a recovery key')));
		assert.equal(relay.status(user, 'B'), 'pending');
		await page.evaluate(async () => {
			await window.b.recover(window.recovery);
			await window.b.revoke('A');
			window.c = await window.openDevice('C');
			const { fingerprint } = (await window.c.devices()).devices.find((d) => d.deviceId === 'C');
			await window.b.approve('C', fingerprint);
			await window.c.gossip({ type: 'request' });
			await window.b.gossip({ type: 'provide', deviceId: 'C' });
			await window.c.gossip();
			await window.c.restore();
		});
		assert.equal(relay.status(user, 'B'), 'active');
		assert.equal(relay.status(user, 'A'), 'revoked');
		assert.equal(relay.status(user, 'C'), 'active');
		for (const device of ['b', 'c']) {
			assert.deepEqual(
				await page.evaluate(async (name) => {
					const d = window[name];
					const list = await d.devices();
					return [
						list.canSign,
						list.hasBackupKey,
						await d.decrypt(window.old.room_id, window.old),
						await d.decrypt(window.group.room_id, window.group),
					];
				}, device),
				[true, true, 'private-text-!dm:hs1', 'private-text-!channel:hs1'],
			);
		}
		await assert.rejects(page.evaluate(() => window.c.decrypt(window.old.room_id, { ...window.old, sender: '@alice:hs1' })));
	},
);

test('Recovery: listing devices after a lost setup and offline read lets only the matching signer rotate and restore history', async (t) => {
	const relay = directory({ failFirstSend: false });
	let offline = false;
	let pending = false;
	let stale = false;
	let incomplete = false;
	let setups = 0;
	let rotations = 0;
	const page = await openBrowser(t, (user, device, op, body) => {
		if (offline) throw new Error('Offline');
		const result = relay.request(user, device, op, body);
		if (op === 'setupRecovery') {
			setups++;
			offline = true;
			throw new Error('Lost setup reply');
		}
		if (op === 'beginRotation') rotations++;
		if (op === 'devices' && pending) result.devices.find((entry) => entry.deviceId === device).status = 'pending';
		if (op === 'devices' && stale) result.backupVersion = 'f'.repeat(32);
		if (op === 'getRecovery' && incomplete) return {};
		return result;
	});
	await openHistory(page);
	const event = await page.evaluate(() => window.sendHistory('unsaved'));
	await assert.rejects(
		page.evaluate(() => window.owner.setupRecovery()),
		/Offline/,
	);
	await page.reload();
	offline = false;
	// Read status before enrollment starts the background queue.
	await page.evaluate(async (user) => {
		const { MatrixDevice } = await import('/device.js');
		window.owner = await MatrixDevice.open(user, 'WEB', (op, body) => window.relay(user, 'WEB', op, body));
	}, local);
	pending = true;
	await page.evaluate(() => window.owner.backup());
	const blocked = await page.evaluate(() => window.owner.devices());
	assert.equal(blocked.canSign, false);
	assert.equal(blocked.hasBackupKey, false);
	pending = false;
	stale = true;
	const inconsistent = await page.evaluate(() => window.owner.devices());
	assert.equal(inconsistent.hasBackupKey, false);
	assert.equal(inconsistent.backupStale, false);
	stale = false;
	incomplete = true;
	assert.equal((await page.evaluate(() => window.owner.devices())).hasBackupKey, false);
	incomplete = false;
	const current = await page.evaluate(() => window.owner.devices());
	assert.equal(current.recoveryEnabled, true);
	assert.equal(current.canSign, true);
	assert.equal(current.hasBackupKey, true);
	assert.equal(current.backupVersion, blocked.backupVersion);
	assert.equal(rotations, 0);
	await page.reload();
	await page.evaluate(async (user) => {
		const { MatrixDevice } = await import('/device.js');
		const open = (id) => MatrixDevice.open(user, id, (op, body) => window.relay(user, id, op, body));
		const owner = await open('WEB');
		await owner.publish();
		const { recoveryKey, version } = await owner.rotateRecovery();
		await owner.commitRotation(version);
		window.fresh = await open('FRESH');
		await window.fresh.publish();
		await window.fresh.recover(recoveryKey);
	}, local);
	assert.equal(await readHistory(page, event, 'fresh'), 'private-text-unsaved');
	assert.equal(setups, 1);
	assert.equal(rotations, 1);
});

test('Replacing a key preserves backed-up history, cancelled reset preserves trust, reset invalidates all siblings and rotates sessions', async (t) => {
	const relay = directory({ failFirstSend: false });
	let deny = true;
	const page = await openBrowser(t, (user, device, op, body) => {
		if (op === 'resetIdentity' && deny) throw new Error('Step-up cancelled');
		return relay.request(user, device, op, body);
	});
	const user = '@owner:rc1';
	await page.evaluate(async (user) => {
		const { MatrixDevice } = await import('/device.js');
		window.openMatrix = async (id, u = user) => {
			const d = await MatrixDevice.open(u, id, (op, body) => window.relay(u, id, op, body));
			await d.publish();
			return d;
		};
		const alice = '@alice:hs1';
		const a = await window.openMatrix('A');
		await window.openMatrix('ALICE', alice);
		window.a = a;
		window.send = async () => a.encrypt('!dm:hs1', [user, alice], 'private-text-identity');
		window.event = {
			event_id: '$before',
			type: 'm.room.encrypted',
			sender: user,
			content: await window.send(),
			origin_server_ts: Date.now(),
		};
		window.oldKey = await a.setupRecovery();
		window.rotation = await a.rotateRecovery();
		window.b = await window.openMatrix('B');
	}, user);
	assert.equal(await page.evaluate(async () => (await window.a.devices()).backupState?.rotation), 'ready');
	await assert.rejects(page.evaluate(() => window.b.recover(window.rotation.recoveryKey)));
	assert.equal(relay.status(user, 'B'), 'pending');
	await page.evaluate(() => window.a.commitRotation(window.rotation.version));
	await assert.rejects(page.evaluate(() => window.b.recover(window.oldKey)));
	assert.equal(relay.status(user, 'B'), 'pending');
	await page.evaluate(() => window.b.recover(window.rotation.recoveryKey));
	assert.equal(await page.evaluate(() => window.b.decrypt('!dm:hs1', window.event)), 'private-text-identity');
	await assert.rejects(
		page.evaluate(() => window.resetDevice(window.a)),
		/Step-up cancelled/,
	);
	assert.equal((await page.evaluate(() => window.a.devices())).canSign, true);
	assert.equal(relay.status(user, 'B'), 'active');
	deny = false;
	await page.evaluate(() => window.resetDevice(window.a));
	assert.equal(relay.status(user, 'B'), 'revoked');
	assert.equal((await page.evaluate(() => window.a.devices())).hasBackupKey, false);
	assert.equal(await page.evaluate(() => window.a.decrypt('!dm:hs1', window.event)), 'private-text-identity');
	assert(await page.evaluate(async () => (await window.send()).session_id !== window.event.content.session_id));
	await page.evaluate(async () => {
		window.c = await window.openMatrix('C');
		await window.a.setupRecovery();
	});
	await assert.rejects(page.evaluate(() => window.c.recover(window.rotation.recoveryKey)));
	assert.equal(relay.status(user, 'C'), 'pending');
});

test('Offline peer identity reset: a missed notification raises a persistent warning and blocks room keys until re-verification', async (t) => {
	const relay = directory({ failFirstSend: false });
	let shares = 0;
	const page = await openBrowser(t, (user, device, op, body) => {
		if (op === 'send') shares++;
		const value = relay.request(user, device, op, body);
		if (op === 'sync') value.device_lists.changed = [];
		return value;
	});
	const users = ['@first:rc1', '@second:hs1'];
	const open = () =>
		page.evaluate(async (users) => {
			const { MatrixDevice } = await import('/device.js');
			window.users = users;
			const [a, b] = await Promise.all(
				users.map(async (user, i) => {
					const id = i === 0 ? 'WEB' : 'REMOTE';
					const d = await MatrixDevice.open(user, id, (op, body) => window.relay(user, id, op, body));
					await d.publish();
					return d;
				}),
			);
			window.a = a;
			window.b = b;
			window.send = () => a.encrypt('!dm:hs1', users, 'private-text-identity-change');
		}, users);
	await open();
	await page.evaluate(async () => {
		await window.send();
		window.a.close();
		await window.resetDevice(window.b);
		window.b.close();
	});
	const before = shares;
	const inspect = () => page.evaluate(() => window.a.inspectRoom(window.users));
	const current = { userId: users[0], deviceId: 'WEB', verified: true };
	const remote = { userId: users[1], deviceId: 'REMOTE', verified: false };
	await page.reload();
	await open();
	await page.evaluate(() => window.a.sync());
	assert.deepEqual(await inspect(), { userId: users[0], devices: [current, remote], changed: [users[1]] });
	assert.deepEqual(await page.evaluate(async () => (await window.a.devices()).identityChanges), [users[1]]);
	await assert.rejects(
		page.evaluate(() => window.send()),
		/identity/i,
	);
	assert.equal(shares, before);
	await page.reload();
	await open();
	assert.deepEqual(await page.evaluate(async () => (await window.a.devices()).identityChanges), [users[1]]);
	const displayed = {};
	const step = async (id, type = 'poll') => {
		const result = await page.evaluate(
			([id, type, flowId]) =>
				window[id].verification(window.users[id === 'a' ? 1 : 0], { type, flowId, ...(type === 'request' && { deviceId: 'REMOTE' }) }),
			[id, type, displayed[id]],
		);
		displayed[id] = result.flowId;
		return result;
	};
	assert.equal((await step('a', 'request')).phase, 'requested');
	assert.equal((await step('b')).phase, 'incoming');
	await step('b', 'accept');
	await step('a');
	await step('a', 'sas');
	await step('b');
	await step('a');
	const { emoji } = await step('b');
	assert.equal(emoji?.length, 7);
	assert.deepEqual((await step('a')).emoji, emoji);
	await step('a', 'confirm');
	await step('b', 'confirm');
	for (let i = 0; i < 4; i++) {
		const left = await step('a');
		const right = await step('b');
		if (left.verified && right.verified) break;
	}
	assert.equal((await step('a')).verified, true);
	assert.deepEqual(await page.evaluate(async () => (await window.a.devices()).identityChanges), []);
	assert.deepEqual(await inspect(), { userId: users[0], devices: [current, { ...remote, verified: true }], changed: [] });
	await page.evaluate(() => window.send());
	assert(shares > before);
	await page.evaluate(() => window.resetDevice(window.b));
	assert.deepEqual(await inspect(), { userId: users[0], devices: [current, remote], changed: [users[1]] });
	assert.deepEqual(await page.evaluate(() => window.a.inspectRoom([window.users[0]])), {
		userId: users[0],
		devices: [current],
		changed: [],
	});
	await assert.rejects(
		page.evaluate(() => window.send()),
		/identity/i,
	);
});

async function verifySibling(page) {
	const displayed = {};
	const step = async (id, type = 'poll') => {
		const result = await page.evaluate(
			({ id, type, flowId, user }) => window[id].verification(user, { type, flowId, ...(type === 'request' && { deviceId: 'HOME' }) }),
			{ id, type, flowId: displayed[id], user: local },
		);
		displayed[id] = result.flowId;
		return result;
	};
	assert.equal((await step('WEB', 'request')).phase, 'requested');
	assert.equal((await step('HOME')).phase, 'incoming');
	await step('HOME', 'accept');
	await step('WEB');
	await step('WEB', 'sas');
	await step('HOME');
	await step('WEB');
	const { emoji } = await step('HOME');
	assert.equal(emoji?.length, 7);
	assert.deepEqual((await step('WEB')).emoji, emoji);
	await step('WEB', 'confirm');
	await step('HOME', 'confirm');
	for (let i = 0; i < 4; i++) {
		const left = await step('WEB');
		const right = await step('HOME');
		if (left.verified && right.verified) break;
	}
	assert.equal((await step('WEB')).verified, true);
	assert.equal((await step('HOME')).verified, true);
}

async function openSigningDevices(page, ids) {
	await page.evaluate(
		async ({ user, ids }) => {
			const { MatrixDevice } = await import('/device.js');
			for (const id of ids) {
				window[id] = await MatrixDevice.open(user, id, (op, body) => window.relay(user, id, op, body));
				await window[id].publish();
			}
			window.approveSibling = async (signer, target) => {
				const { devices } = await signer.devices();
				await signer.approve(target, devices.find(({ deviceId }) => deviceId === target).fingerprint);
			};
		},
		{ user: local, ids },
	);
}

async function signingState(page, id) {
	return page.evaluate(async (id) => {
		const { canSign, hasBackupKey } = await window[id].devices();
		const { machine } = window[id];
		const backup = await machine.getBackupKeys();
		const inbox = await machine.getSecretsFromInbox('m.megolm_backup.v1');
		return { canSign, hasBackupKey, receivedBackup: Boolean(backup.decryptionKey || inbox.size) };
	}, id);
}

const withoutSecrets = { canSign: false, hasBackupKey: false, receivedBackup: false };
const signingOnly = { ...withoutSecrets, canSign: true };

for (const recovery of [false, true]) {
	test(`Signing handoff: only the compared sibling can approve another device after reload (${recovery ? 'with' : 'without'} recovery)`, async (t) => {
		const relay = directory({ failFirstSend: false });
		const recipients = new Set();
		const requested = new Set();
		const page = await openBrowser(t, (user, device, op, body) => {
			if (op === 'controlSend' && body.type === 'm.room.encrypted') {
				for (const id of Object.keys(body.messages[user])) recipients.add(id);
			}
			if (op === 'controlSend' && device === 'HOME' && body.type === 'm.secret.request') {
				for (const content of Object.values(body.messages[user])) {
					if (content.action === 'request') requested.add(content.name);
				}
			}
			return relay.request(user, device, op, body);
		});
		await openSigningDevices(page, ['WEB', 'HOME', 'OTHER', 'THIRD']);
		await page.evaluate(async (recovery) => {
			if (recovery) await window.WEB.setupRecovery();
			await window.approveSibling(window.WEB, 'HOME');
			await window.approveSibling(window.WEB, 'OTHER');
			await window.HOME.sync();
			await window.OTHER.gossip({ type: 'request' });
			await window.WEB.sync();
		}, recovery);
		assert.deepEqual(await signingState(page, 'HOME'), withoutSecrets);
		await assert.rejects(
			page.evaluate(() => window.approveSibling(window.HOME, 'THIRD')),
			/requires signing keys/,
		);
		await verifySibling(page);
		await page.evaluate(async () => {
			await window.HOME.sync();
			await window.WEB.sync();
			await window.HOME.sync();
			await window.OTHER.sync();
		});
		assert.deepEqual(await signingState(page, 'HOME'), signingOnly);
		assert.deepEqual(await signingState(page, 'OTHER'), withoutSecrets);
		assert.deepEqual(await signingState(page, 'THIRD'), withoutSecrets);
		assert.equal(relay.status(local, 'THIRD'), 'pending');
		assert.deepEqual(recipients, new Set(['HOME']));
		assert.deepEqual(requested, new Set(['m.cross_signing.master', 'm.cross_signing.self_signing', 'm.cross_signing.user_signing']));

		await page.reload();
		await openSigningDevices(page, ['HOME']);
		assert.deepEqual(await signingState(page, 'HOME'), signingOnly);
		await page.evaluate(() => window.approveSibling(window.HOME, 'THIRD'));
		assert.equal(relay.status(local, 'THIRD'), 'active');
	});
}

test('Signing handoff: delayed requests need explicit approval once the comparison window closes', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	await openSigningDevices(page, ['WEB', 'HOME']);
	await page.evaluate(() => window.approveSibling(window.WEB, 'HOME'));
	await verifySibling(page);
	await page.evaluate(() => window.HOME.sync());
	assert.equal(await page.evaluate(async () => (await window.HOME.devices()).signingTransferPending), true);

	await page.clock.setFixedTime(new Date(Date.now() + 60_000));
	await page.evaluate(async () => {
		await window.WEB.sync();
		await window.HOME.sync();
	});
	assert.deepEqual(await signingState(page, 'HOME'), withoutSecrets);
	assert.ok(!(await page.evaluate(async () => (await window.HOME.devices()).signingTransferPending)));
	assert.deepEqual(await page.evaluate(async () => (await window.WEB.gossip()).requests), ['HOME']);
	await page.evaluate(async () => {
		await window.WEB.gossip({ type: 'provide', deviceId: 'HOME' });
		await window.HOME.sync();
	});
	assert.deepEqual(await signingState(page, 'HOME'), signingOnly);
});

test('Signing handoff: an interrupted delivery can be retried manually after reload', async (t) => {
	const relay = directory({ failFirstSend: false });
	let interrupted = 0;
	let offline = true;
	const page = await openBrowser(t, (user, device, op, body) => {
		if (offline && device === 'WEB' && op === 'controlSend' && body.type === 'm.room.encrypted' && body.messages[user].HOME) {
			// Lose the last replies after one key has reached the Rust store.
			if (++interrupted > 1) return {};
		}
		return relay.request(user, device, op, body);
	});
	await openSigningDevices(page, ['WEB', 'HOME']);
	await page.evaluate(async () => {
		await window.approveSibling(window.WEB, 'HOME');
		await window.WEB.sync();
	});
	await verifySibling(page);
	await page.evaluate(async () => {
		await window.HOME.sync();
		await window.WEB.sync();
		await window.HOME.sync();
	});
	assert(interrupted > 1, 'Expected a partially delivered signing handoff');
	assert.deepEqual(await signingState(page, 'HOME'), withoutSecrets);

	await page.reload();
	offline = false;
	await openSigningDevices(page, ['WEB', 'HOME']);
	await page.evaluate(async () => {
		await window.HOME.gossip({ type: 'request' });
		await window.WEB.gossip({ type: 'provide', deviceId: 'HOME' });
		await window.HOME.gossip();
	});
	assert.deepEqual(await signingState(page, 'HOME'), signingOnly);
});

test('Self-verification retries history missed between directory approval and the final comparison', async (t) => {
	const relay = directory({ failFirstSend: false });
	const page = await openBrowser(t, relay.request);
	await openHistory(page);
	const event = await page.evaluate(() => window.sendHistory('before-login'));
	await page.evaluate(async (user) => {
		window.WEB = window.owner;
		window.HOME = await window.openHistoryDevice(user, 'HOME');
		const { devices } = await window.WEB.devices();
		await window.WEB.approve('HOME', devices.find(({ deviceId }) => deviceId === 'HOME').fingerprint);
	}, local);
	await assert.rejects(readHistory(page, event, 'HOME'), /Waiting for Matrix room key/);
	await page.evaluate(() => window.WEB.sync());
	await verifySibling(page);
	await assert.rejects(readHistory(page, event, 'HOME'), /Waiting for Matrix room key/);
	await page.evaluate(async () => {
		await window.WEB.sync();
		await window.HOME.sync();
	});
	assert.equal(await readHistory(page, event, 'HOME'), 'private-text-before-login');
});

test('Logout trusts only a live sibling with an interactive verification, not approval alone', async (t) => {
	const relay = directory({ failFirstSend: false });
	let mismatch = false;
	const page = await openBrowser(t, (user, device, op, body) => {
		const response = relay.request(user, device, op, body);
		if (mismatch && op === 'devices') response.devices.find((item) => item.deviceId === 'HOME').fingerprint = 'changed';
		return response;
	});
	await page.evaluate(async (user) => {
		const { MatrixDevice } = await import('/device.js');
		for (const id of ['WEB', 'HOME']) {
			window[id] = await MatrixDevice.open(user, id, (op, body) => window.relay(user, id, op, body));
			await window[id].publish();
		}
		await window.WEB.setupRecovery();
		await window.WEB.backup();
	}, local);
	const sibling = () => page.evaluate(async () => (await window.WEB.devices('logout')).verifiedSiblingId);
	assert.equal(await sibling(), undefined);
	await page.evaluate(async () => {
		const { devices } = await window.WEB.devices();
		await window.WEB.approve('HOME', devices.find(({ deviceId }) => deviceId === 'HOME').fingerprint);
		await window.WEB.sync();
	});
	assert.equal(relay.status(local, 'HOME'), 'active');
	assert.equal(await sibling(), undefined);
	await verifySibling(page);
	assert.equal(await sibling(), 'HOME');
	mismatch = true;
	assert.equal(await sibling(), undefined);
	mismatch = false;
	await page.evaluate(() => window.WEB.revoke('HOME'));
	assert.equal(await sibling(), undefined);
});

for (const revoker of ['WEB', 'OFFICE']) {
	test(`Unread sibling history: WEB first reads HOME's message after ${revoker} revokes HOME and WEB reloads`, async (t) => {
		const relay = directory({ failFirstSend: false });
		let offline = false;
		const page = await openBrowser(t, (user, device, op, body) => {
			if (offline && op === 'query') throw new Error('sender directory unavailable');
			return relay.request(user, device, op, body);
		});
		const users = [local, remote, third];
		await openHistory(page, users);
		const [first, second] = await page.evaluate(
			async ({ users, roomId, revoker }) => {
				window.WEB = window.owner;
				for (const id of revoker === 'WEB' ? ['HOME'] : ['OFFICE', 'HOME']) {
					window[id] = await window.openHistoryDevice(users[0], id);
					const { devices } = await window.WEB.devices();
					await window.WEB.approve(id, devices.find(({ deviceId }) => deviceId === id).fingerprint);
					await window[id].sync();
				}
				const send = async (id) => ({
					type: 'm.room.encrypted',
					event_id: `$${id}`,
					room_id: roomId,
					sender: users[0],
					origin_server_ts: Date.now(),
					content: await window.HOME.encrypt(roomId, users, `private-text-${id}`, undefined, 'a'.repeat(64)),
				});
				return [await send('first'), await send('second')];
			},
			{ users, roomId, revoker },
		);
		relay.release();
		await page.evaluate(async (revoker) => {
			await window.WEB.sync();
			await window.WEB.devices();
			await window[revoker].revoke('HOME');
			await window.WEB.sync();
		}, revoker);
		assert.equal(relay.status(local, 'HOME'), 'revoked');

		await page.reload();
		await openHistory(page, users);
		await assert.rejects(readHistory(page, { ...first, content: { ...first.content, device_id: 'WEB' } }, 'owner'), /sender device/i);
		assert.equal(await readHistory(page, first, 'owner'), 'private-text-first');

		await page.reload();
		await openHistory(page, users, false);
		offline = true;
		assert.equal(await readHistory(page, second, 'owner'), 'private-text-second');
	});
}

test('Matrix devices: Rust signs only fingerprint-confirmed siblings, rotates DM and channel keys, preserves history and excludes revoked devices', async (t) => {
	const relay = directory({ failFirstSend: false });
	const alice = '@alice:rc1';
	const bob = '@bob:hs1';
	const carol = '@carol:hs1';
	const accounts = { A: alice, B: bob, C: carol, A2: alice, B2: bob, pending: alice };
	const dm = '!devices:rc1';
	const channel = '!channel:rc1';
	let fault;
	const page = await openBrowser(t, (user, device, op, body) => {
		if (op === 'signatures' && fault === 'interrupt-approval') throw new Error('Signature delivery interrupted');
		const response = relay.request(user, device, op, body);
		if (op === 'devices' && fault === 'fingerprint') response.devices.find((d) => d.deviceId === device).fingerprint = 'wrong';
		if (op === 'query' && response.device_keys[bob]) {
			if (fault === 'unsigned') {
				const signed = response.device_keys[bob].B2.signatures[bob];
				for (const key of Object.keys(signed)) if (key !== 'ed25519:B2') delete signed[key];
			}
			if (fault === 'master') response.master_keys[bob] = response.master_keys[alice];
		}
		return response;
	});
	const open = (ids) =>
		page.evaluate(
			async ({ ids, accounts }) => {
				const { MatrixDevice } = await import('/device.js');
				window.devices ??= {};
				for (const id of ids) {
					const user = accounts[id];
					const device = await MatrixDevice.open(user, id, (op, body) => window.relay(user, id, op, body));
					window.devices[id] = device;
					await device.publish();
				}
			},
			{ ids, accounts },
		);
	const list = (id) => page.evaluate((id) => window.devices[id].devices(), id);
	const approve = (id, target, fingerprint) =>
		page.evaluate(({ id, target, fingerprint }) => window.devices[id].approve(target, fingerprint), { id, target, fingerprint });
	const revoke = (id, target) => page.evaluate(({ id, target }) => window.devices[id].revoke(target), { id, target });
	const send = async (id, room, name) => {
		const peers = room === dm ? [alice, bob] : [alice, bob, carol];
		const membership = room === dm ? undefined : 'a'.repeat(64);
		const content = await page.evaluate(
			({ id, room, name, peers, membership }) => window.devices[id].encrypt(room, peers, `private-text-${name}`, undefined, membership),
			{ id, room, name, peers, membership },
		);
		return { type: 'm.room.encrypted', content, sender: accounts[id], event_id: `$${name}`, room_id: room, origin_server_ts: Date.now() };
	};
	const read = async (id, event) => {
		const text = await page.evaluate(({ id, event }) => window.devices[id].decrypt(event.room_id, event), { id, event });
		assert.equal(text, `private-text-${event.event_id.slice(1)}`);
	};
	// Bypass both REST authorization and MatrixDevice's sender checks, even on a revoked machine.
	const excluded = (id, event) =>
		page.evaluate(
			async ({ id, event }) => {
				const { DecryptionSettings, DecryptionErrorCode, MegolmDecryptionError, RoomId, TrustRequirement } = await import('/device.js');
				try {
					const policy = new DecryptionSettings(TrustRequirement.Untrusted);
					await window.devices[id].machine.decryptRoomEvent(JSON.stringify(event), new RoomId(event.room_id), policy);
				} catch (error) {
					if (error instanceof MegolmDecryptionError && error.code === DecryptionErrorCode.MissingRoomKey) return;
					throw error;
				}
				throw new Error('Excluded device received a usable Megolm key');
			},
			{ id, event },
		);

	await open(['A', 'B', 'C']);
	await page.evaluate(() => Promise.all(Object.values(window.devices).map((device) => device.sync())));
	const before = await send('A', dm, 'before');
	relay.release();
	await read('B', before);
	const oldGroup = await send('A', channel, 'old-group');
	await read('C', oldGroup);
	await open(['A2', 'B2', 'pending']);
	assert.equal(relay.status(alice, 'A2'), 'pending');
	const pending = await list('A2');
	assert.equal(pending.currentDeviceId, 'A2');
	assert.equal(pending.primaryDeviceId, 'A');
	assert(!('keys' in pending));
	assert(!('keys' in (await list('A'))));
	const { fingerprint } = pending.devices.find((d) => d.deviceId === 'A2');
	const other = (await list('B2')).devices.find((d) => d.deviceId === 'B2').fingerprint;
	assert.notEqual(fingerprint, other);
	fault = 'fingerprint';
	await assert.rejects(list('A2'), /fingerprint/i);
	fault = undefined;
	await assert.rejects(approve('A', 'A2', other), /fingerprint/i);
	fault = 'interrupt-approval';
	await assert.rejects(approve('A', 'A2', fingerprint), /Signature delivery interrupted/);
	fault = undefined;
	await assert.rejects(send('A2', dm, 'premature'), /pending/i);
	const waiting = await send('A', dm, 'pending');
	assert.equal(waiting.content.session_id, before.content.session_id);
	await excluded('A2', waiting);
	await page.reload();
	await open(['A', 'B', 'C', 'A2', 'B2', 'pending']);
	await approve('A', 'A2', fingerprint);
	assert.equal(relay.status(alice, 'A2'), 'active');
	await assert.rejects(approve('A2', 'pending', fingerprint), /signing/i);
	const own = await send('A', dm, 'own');
	assert.notEqual(own.content.session_id, before.content.session_id);
	await read('A2', own);
	await excluded('A2', before);
	await excluded('pending', own);
	await approve('B', 'B2', other);
	fault = 'unsigned';
	await assert.rejects(send('A', dm, 'unsigned'), /signed|signature/i);
	fault = undefined;
	const both = await send('A', dm, 'both');
	assert.notEqual(both.content.session_id, own.content.session_id);
	await read('A2', both);
	await read('B', both);
	await read('B2', both);
	await excluded('B2', own);
	const group = await send('A', channel, 'new-group');
	assert.notEqual(group.content.session_id, oldGroup.content.session_id);
	await read('B2', group);
	await excluded('B2', oldGroup);
	await read('C', group);
	const reply = await send('B2', dm, 'reply');
	await read('B', reply);
	await read('A', reply);
	await page.reload();
	await open(['A', 'B', 'C', 'A2', 'B2', 'pending']);
	await read('A2', group);
	await read('A2', reply);
	assert.equal((await send('A', dm, 'reload')).content.session_id, both.content.session_id);
	await revoke('A', 'A2');
	const noSibling = await send('A', dm, 'without-sibling');
	assert.notEqual(noSibling.content.session_id, both.content.session_id);
	await read('B2', noSibling);
	await excluded('A2', noSibling);
	await revoke('B', 'B2');
	await assert.rejects(list('B2'), /revoked/i);
	await assert.rejects(send('A2', dm, 'revoked'), /revoked/i);
	for (const previous of [noSibling, group]) {
		const current = await send('A', previous.room_id, `after-${previous.event_id.slice(1)}`);
		assert.notEqual(current.content.session_id, previous.content.session_id);
		await read('B', current);
		if (current.room_id === channel) await read('C', current);
		await excluded('B2', current);
		await excluded('A2', current);
	}
	await read('A', reply);
	await read('B', reply);
	await read('A2', both);
	await read('B2', group);
	fault = 'master';
	await assert.rejects(send('A', dm, 'changed-master'), /identity/i);
	fault = undefined;

	const replacement = (await list('pending')).devices.find((d) => d.deviceId === 'pending').fingerprint;
	await approve('A', 'pending', replacement);
	await revoke('pending', 'A');
	assert.equal((await list('pending')).primaryDeviceId, undefined);
	const handover = await send('B', dm, 'handover');
	await read('pending', handover);
	await excluded('A', handover);
	await page.reload();
	await open(['pending', 'B']);
	await read('B', await send('pending', dm, 'no-signing-secret'));
	await read('B', both);
});
