import assert from 'node:assert/strict';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { chromium } from 'playwright';
import { build } from 'vite';

import { directory } from '../../../../../../packages/e2ee-matrix/tests/directory.mjs';

const source = resolve(process.env.MATRIX_SOURCE || resolve(import.meta.dirname, '../../../../../../packages/e2ee-matrix/src'));
const client = resolve(import.meta.dirname, '../../..');

async function openClient(t, post, userAgent, base = '') {
	assert(existsSync(resolve(source, 'MatrixClient.ts')), 'No Matrix client to open a joined DM');
	const { output } = await build({
		configFile: false,
		base: './',
		logLevel: 'error',
		resolve: { alias: [{ find: /^@rocket\.chat\/e2ee-matrix\/(.+)$/, replacement: `${source}/$1.ts` }] },
		plugins: [
			{
				name: 'matrix-client-test',
				resolveId(id) {
					if (id === 'client-test') return `\0${id}`;
				},
				load(id) {
					if (id === '\0client-test')
						return `
					export * from '${source}/MatrixClient.ts';
					export * from '${source}/MatrixQuoteCache.ts';
					export * from '${source}/MatrixFailures.ts';
					export * from '${source}/MatrixDevice.ts';
					export { onMatrixIdentityAlert } from '${source}/MatrixIdentityAlerts.ts';
					export { parkMatrixLogin } from '${source}/MatrixLogin.ts';
					export { recoveryJournal } from '${source}/MatrixRecoveryJournal.ts';
					export { clearLocalSession } from '${client}/meteor/accounts.ts';
					export { setStorageBackend } from '${client}/lib/sdk/storage.ts';
					export * from '${source}/MatrixWake.ts';
					export * from '${client}/lib/onClientMessageReceived.ts';
					export * from '${client}/lib/queryClient.ts';
					export * from '${client}/stores/Messages.ts';
					export * from '${client}/stores/Rooms.ts';
					import '${client}/lib/e2ee/matrixHost.ts';
					export { PublicSettings } from '${client}/stores/Settings.ts';
					export * from '${client}/stores/Subscriptions.ts';`;
				},
			},
		],
		build: {
			write: false,
			rolldownOptions: { input: 'client-test', preserveEntrySignatures: 'strict', output: { entryFileNames: 'client.js' } },
		},
	});
	const browser = await chromium.launch();
	t.after(() => browser.close());
	let relayError;
	t.after(() => {
		if (relayError) throw relayError;
	});
	const routeRequest = (route) => {
		const { pathname, origin } = new URL(route.request().url());
		if (origin !== 'https://matrix.test') return route.abort();
		if (pathname.startsWith(`${base}/api/v1/`)) {
			try {
				assert.equal(route.request().method(), 'POST');
				return route.fulfill({ json: post(pathname.slice(base.length + 4), route.request().postDataJSON()) });
			} catch (error) {
				relayError ??= error;
				return route.abort();
			}
		}
		if (pathname === '/')
			return route.fulfill({ contentType: 'text/html', body: `<!doctype html>${base ? `<base href="${base}/">` : ''}` });
		const file = output.find(({ fileName }) => `/${fileName}` === pathname);
		if (!file) return route.abort();
		return file.type === 'chunk'
			? route.fulfill({ contentType: 'text/javascript', body: file.code })
			: route.fulfill({ contentType: 'application/wasm', body: Buffer.from(file.source) });
	};
	const context = await browser.newContext({ userAgent });
	const page = await context.newPage();
	await page.route('**/*', routeRequest);
	return { browser, page, routeRequest };
}

test('Matrix device names', async (t) => {
	const relay = directory();
	const userId = '@alice:rc1';
	const uploads = [];
	const sibling = { deviceId: 'OTHER', fingerprint: 'other-key', status: 'pending' };
	const { page } = await openClient(
		t,
		(path, params) => {
			const { op, deviceId, body } = params;
			assert.equal(path, '/v1/federation.e2ee');
			if (op === 'info') return { success: true, result: { userId, status: relay.status(userId, deviceId) } };
			if (op === 'upload') uploads.push(body);
			if (op === 'renameDevice') {
				assert.deepEqual(params, {
					op,
					deviceId: uploads[0].device_keys.device_id,
					body: { deviceId: 'OTHER', displayName: 'Home laptop' },
				});
				sibling.displayName = body.displayName;
				return { success: true, result: {} };
			}
			const result = relay.request(userId, deviceId, op, body);
			if (op === 'devices') result.devices.push(sibling);
			if (op === 'sync') result.device_one_time_keys_count.signed_curve25519 = 0;
			return { success: true, result };
		},
		'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:134.0) Gecko/20100101 Firefox/134.0',
	);
	await page.goto('https://matrix.test/');
	const replenished = page.waitForResponse(
		(response) => {
			if (!response.url().endsWith('/federation.e2ee')) return false;
			const { op, body } = response.request().postDataJSON();
			return op === 'upload' && !body.device_keys && Object.keys(body.one_time_keys ?? {}).length > 0;
		},
		{ timeout: 10000 },
	);
	await Promise.all([
		replenished,
		page.evaluate(async () => {
			localStorage.setItem('Meteor.userId', 'alice');
			localStorage.setItem('Meteor.loginToken', 'device-name-test');
			const client = await import('/client.js');
			client.startMatrix(true);
			await client.listMatrixDevices();
		}),
	]);
	await t.test('sends the browser name only at enrollment and outside the signed keys', () => {
		assert.equal(uploads[0].initial_device_display_name, 'Firefox on Windows');
		assert(!('initial_device_display_name' in uploads[0].device_keys));
		for (const refill of uploads.slice(1)) assert(!('initial_device_display_name' in refill));
	});
	await t.test('renames a sibling without changing its trust or confusing it with the actor', async () => {
		const renamed = await page.evaluate(async () => {
			const client = await import('/client.js');
			await client.renameMatrixDevice('OTHER', 'Home laptop');
			return (await client.readMatrixDeviceStatus()).devices.find(({ deviceId }) => deviceId === 'OTHER');
		});
		assert.deepEqual(renamed, { ...sibling, displayName: 'Home laptop' });
	});
});

async function personRoom(t) {
	const relay = directory({ failFirstSend: false });
	const peers = ['@alice:rc1', '@bob:rc2'];
	const encryption = { algorithm: 'm.megolm.v1.aes-sha2' };
	const roomId = '!pair:rc1';
	const audience = '1'.repeat(64);
	const deviceRevision = '2'.repeat(64);
	const signed = [];
	const events = [];
	const timeline = [];
	let holdTimeline = false;
	const openDevice = async (index, { pending = false } = {}) => {
		const userId = peers[index];
		const peer = peers[1 - index];
		const { page, routeRequest } = await openClient(t, (path, params) => {
			if (path === '/v1/chat.sendMessage') {
				const { message } = params;
				assert.equal(message.rid, 'dm');
				assert.equal(params.matrixAudience, audience);
				assert.equal(params.matrixDeviceRevision, deviceRevision);
				assert.equal(message.content.algorithm, encryption.algorithm);
				assert(message.content.ciphertext && message.content.session_id);
				assert(!JSON.stringify(params).includes('m.key.verification'));
				const federation = { sender: userId, eventId: `$verification${events.length}`, originServerTs: Date.now() };
				events.push({ ...message, federation });
				return { success: true, message: events.at(-1) };
			}
			const { op, body, rid, deviceId } = params;
			if (path === '/v1/federation.e2ee.reset') return { success: true, result: relay.request(userId, deviceId, 'resetIdentity', body) };
			if (op === 'verificationEvents') {
				assert(['dm', 'second'].includes(rid));
				assert.deepEqual(body, {});
				return {
					success: true,
					result: { events: rid === 'dm' && !holdTimeline ? timeline.filter(({ sender }) => sender !== userId) : [] },
				};
			}
			if (op === 'verificationSend') {
				assert.equal(rid, 'dm');
				assert.equal(body.audience, audience);
				assert.equal(body.revision, deviceRevision);
				const { type, content } = body;
				if (type === 'm.room.message') assert.equal(content.msgtype, 'm.key.verification.request');
				else assert.match(type, /^m\.key\.verification\./);
				const event_id = `$timeline${timeline.length}`;
				timeline.push({ type, content, sender: userId, event_id, origin_server_ts: Date.now() });
				return { success: true, result: { event_id } };
			}
			if (op === 'info' || op === 'readInfo') {
				const dm = { roomId: rid === 'second' ? '!other:rc1' : roomId, peers, encryption, audience, deviceRevision };
				return { success: true, result: { userId, status: relay.status(userId, deviceId), ...(rid && dm) } };
			}
			if (op === 'send') {
				assert.equal(rid, 'dm');
				assert.equal(body.audience, audience);
				assert.equal(body.revision, deviceRevision);
				assert.equal(body.type, 'm.room.encrypted');
			}
			if (op === 'controlSend') assert(!body.type.startsWith('m.key.verification.'));
			if (op === 'trustSign') signed.push(userId);
			return { success: true, result: relay.request(userId, deviceId, op, body) };
		});
		const open = async (waitForSync = true) => {
			await page.goto('https://matrix.test/');
			const sync =
				waitForSync &&
				page.waitForResponse((response) => response.url().endsWith('/federation.e2ee') && response.request().postDataJSON().op === 'sync');
			await page.evaluate(
				async ({ userId, peer, roomId, encryption }) => {
					localStorage.setItem('Meteor.userId', userId);
					if (!localStorage.getItem('Meteor.loginToken')) localStorage.setItem('Meteor.loginToken', crypto.randomUUID());
					const client = await import('/client.js');
					client.startMatrix(true);
					await client.listMatrixDevices();
					const room = { _id: 'dm', t: 'd', federated: true, federation: { version: 1, mrid: roomId, encryption } };
					client.Rooms.state.store(room);
					client.Subscriptions.state.store({ _id: 'subscription', rid: 'dm' });
					let displayed;
					window.verify = async (type, target = peer, t = 'd') => {
						const action = typeof type === 'string' ? { type, flowId: displayed } : type;
						const result = await client.verifyMatrixIdentity(target, action, { ...room, t });
						displayed = result.flowId;
						return result;
					};
					window.otherDm = () =>
						client.verifyMatrixIdentity(
							peer,
							{ type: 'poll' },
							{ ...room, _id: 'second', federation: { ...room.federation, mrid: '!other:rc1' } },
						);
					window.receive = (message) => client.onClientMessageReceived(message);
					window.inspect = () => client.inspectMatrixRoom(room);
					window.readStatus = client.readMatrixDeviceStatus;
					window.reset = client.resetMatrixIdentity;
					window.text = async () =>
						client.sendMatrixText(await client.resolveMatrixRoom(room), crypto.randomUUID(), 'private-text-no-downgrade');
				},
				{ userId, peer, roomId, encryption },
			);
			if (sync) await sync;
			await page.evaluate(() => window.readStatus());
		};
		await open(!pending);
		let cursor = 0;
		const step = async (type = 'poll') => {
			for (; cursor < events.length; cursor++) {
				const event = events[cursor];
				if (event.federation.sender !== peer) continue;
				const received = await page.evaluate((event) => window.receive(event), event);
				assert.equal(received.e2e, 'done', `unreadable event ${cursor}`);
				assert(!received.msg?.includes('m.key.verification'));
			}
			return page.evaluate((type) => window.verify(type), type);
		};
		const expect = async (phase, action) => {
			const state = await step(action);
			assert.equal(state.phase, phase, `${userId} ${action ?? 'poll'}`);
			return state;
		};
		const follower = async () => {
			const tab = await page.context().newPage();
			await tab.route('**/*', routeRequest);
			await tab.goto('https://matrix.test/');
			return tab
				.evaluate(
					async ({ peer, roomId, encryption }) => {
						const client = await import('/client.js');
						client.startMatrix(true);
						const room = { _id: 'dm', t: 'd', federated: true, federation: { version: 1, mrid: roomId, encryption } };
						return client.verifyMatrixIdentity(peer, { type: 'poll' }, room);
					},
					{ peer, roomId, encryption },
				)
				.finally(() => tab.close());
		};
		return { page, open, step, expect, follower, routeRequest };
	};
	const clients = await Promise.all([openDevice(0), openDevice(1)]);
	const compare = async (first, second, element = false) => {
		const initial = await first.expect('requested', element ? { type: 'requestRoom', timeline: true } : 'requestRoom');
		assert.equal(!!initial.timeline, element);
		if (!element) relay.release();
		const request = events.at(-1);
		const eventId = element ? timeline.at(-1).event_id : request.federation.eventId;
		if (!element) await second.page.evaluate((event) => window.receive(event), request);
		assert.notEqual((await second.page.evaluate(() => window.otherDm())).phase, 'incoming');
		assert.equal(!!(await second.expect('incoming')).timeline, element);
		await second.expect('ready', 'accept');
		assert.deepEqual((element ? timeline : events).at(-1).content['m.relates_to'], { rel_type: 'm.reference', event_id: eventId });
		await first.expect('ready');
		await second.expect('waiting', 'sas');
		await first.expect('waiting');
		await second.expect('waiting');
		const left = await first.expect('sas');
		const right = await second.expect('sas');
		assert.equal(left.emoji.length, 7);
		assert.deepEqual(left.emoji, right.emoji);
	};
	const cross = async () => {
		holdTimeline = true;
		const roots = await Promise.all(
			clients.map(async (client) => (await client.expect('requested', { type: 'requestRoom', timeline: true })).flowId),
		);
		holdTimeline = false;
		assert.notEqual(roots[0], roots[1]);
		return roots;
	};
	return { clients, peers, relay, events, signed, compare, timeline, cross, openDevice };
}

test('Directory recovery: owner forwards only typed room query and key-share refusals to the follower', async (t) => {
	const {
		clients: [alice],
		events,
	} = await personRoom(t);
	const follower = await alice.page.context().newPage();
	await follower.route('**/*', alice.routeRequest);
	await follower.goto('https://matrix.test/');
	await follower.evaluate(async () => {
		const client = await import('/client.js');
		client.startMatrix();
		const room = { _id: 'dm', t: 'd', federated: true, federation: { version: 1, mrid: '!pair:rc1' } };
		window.attempt = async () => {
			try {
				await client.sendMatrixText(await client.resolveMatrixRoom(room), crypto.randomUUID(), 'cross-tab draft');
				return 'sent';
			} catch (error) {
				if (client.MatrixRoomKeyDeniedError && error instanceof client.MatrixRoomKeyDeniedError) return 'denied';
				return client.MatrixDirectoryUnavailableError && error instanceof client.MatrixDirectoryUnavailableError ? 'temporary' : 'terminal';
			}
		};
	});
	let fail;
	let denied = false;
	await alice.page.route('**/federation.e2ee', (route) => {
		const { op, rid } = route.request().postDataJSON();
		if (!rid || op !== fail) return route.fallback();
		if (denied) return route.fulfill({ status: 403, json: { success: false, errorType: 'error-forbidden', error: 'Forbidden' } });
		return route.fulfill({
			status: 503,
			json: { success: false, errorType: 'error-matrix-directory-unavailable', error: 'Matrix device directory temporarily unavailable' },
		});
	});
	for (fail of ['query', 'send']) {
		assert.equal(await follower.evaluate(() => window.attempt()), 'temporary');
		assert.equal(events.length, 0);
	}
	denied = true;
	fail = 'send';
	assert.equal(await follower.evaluate(() => window.attempt()), 'denied');
	assert.equal(events.length, 0);
	fail = undefined;
	assert.equal(await follower.evaluate(() => window.attempt()), 'sent');
	assert.equal(events.length, 1);
});

test('Encrypted quotes: the reply identifies only the selected event, including inside a thread', async (t) => {
	const {
		clients: [alice, bob],
		events,
		relay,
	} = await personRoom(t);
	await alice.page.evaluate(() => window.text());
	const root = events[0];
	for (const threaded of [false, true]) {
		await alice.page.evaluate(
			async ({ root, threaded }) => {
				const client = await import('/client.js');
				const room = await client.resolveMatrixRoom(client.Rooms.state.get('dm'));
				room.attempt = { replyTo: root.federation.eventId };
				if (threaded)
					room.attempt.thread = { tmid: root._id, root: root.federation.eventId, previous: '$latest', tshow: false, current: () => true };
				await client.sendMatrixText(room, crypto.randomUUID(), 'private-text-quote');
			},
			{ root, threaded },
		);
		const sent = events.at(-1);
		const expected = { 'm.in_reply_to': { event_id: root.federation.eventId } };
		if (threaded) Object.assign(expected, { rel_type: 'm.thread', event_id: root.federation.eventId, is_falling_back: false });
		assert.deepEqual(sent.content['m.relates_to'], expected);
		assert(!JSON.stringify(sent).includes('private-text-'));
		relay.release();
		const received = await bob.page.evaluate((event) => window.receive(event), sent);
		assert.equal(received.msg, 'private-text-quote');
		assert.deepEqual(received.content['m.relates_to'], expected);
	}
});

test('Encrypted quotes: changing the target invalidates a lost acknowledgement', async (t) => {
	const {
		clients: [alice],
	} = await personRoom(t);
	const attempts = [];
	await alice.page.route('**/api/v1/chat.sendMessage', (route) => {
		attempts.push(route.request().postDataJSON().message);
		return route.abort();
	});
	for (const replyTo of ['$one', '$one', '$two', undefined]) {
		await assert.rejects(
			alice.page.evaluate(async (replyTo) => {
				const client = await import('/client.js');
				const context = await client.resolveMatrixRoom(client.Rooms.state.get('dm'));
				context.attempt = { replyTo };
				await client.sendMatrixText(context, crypto.randomUUID(), 'same text', window);
			}, replyTo),
		);
	}
	assert.deepEqual(attempts[1], attempts[0]);
	assert.notEqual(attempts[2]._id, attempts[0]._id);
	assert.deepEqual(attempts[2].content['m.relates_to'], { 'm.in_reply_to': { event_id: '$two' } });
	assert.notEqual(attempts[3]._id, attempts[2]._id);
	assert.equal(attempts[3].content['m.relates_to'], undefined);
});

test('Encrypted quotes: a single remote ciphertext follows late room keys, edits and logout outside the visible history', async (t) => {
	const {
		clients: [alice, bob],
		events,
		relay,
	} = await personRoom(t);
	await alice.page.evaluate(() => window.text());
	const { federation, _id } = events[0];
	await alice.page.evaluate(async (target) => {
		const client = await import('/client.js');
		await client.sendMatrixEdit(
			await client.resolveMatrixRoom(client.Rooms.state.get('dm')),
			crypto.randomUUID(),
			'latest quote',
			target,
			window,
		);
	}, federation.eventId);
	const original = {
		...events[0],
		msg: '',
		u: { _id: 'alice', username: 'alice' },
		ts: new Date(),
		_updatedAt: new Date(),
		federation: { ...federation, replacementRevision: 1, replacement: { ...events[1].federation, content: events[1].content } },
	};
	const requests = [];
	await bob.page.route('**/federation.e2ee', (route) => {
		const { op, rid, body } = route.request().postDataJSON();
		if (op !== 'quote') return route.fallback();
		requests.push({ rid, body });
		return route.fulfill({ json: { success: true, result: { message: original } } });
	});
	await bob.page.evaluate(async (id) => {
		const client = await import('/client.js');
		window.quote = () => client.getMatrixQuote('dm', id);
		window.subscribe = () => client.subscribeMatrixQuote('dm', id, () => {});
		window.off = [window.subscribe(), window.subscribe()];
		window.wake = client.wakeMatrix;
	}, federation.eventId);
	await bob.page.waitForFunction(() => window.quote()?.e2e === 'pending', null, { timeout: 8000 });
	relay.release();
	await bob.page.evaluate(() => window.wake());
	await bob.page.waitForFunction(() => window.quote()?.msg === 'latest quote', null, { timeout: 8000 });
	assert.equal(
		await bob.page.evaluate(async (id) => {
			const client = await import('/client.js');
			window.off.forEach((unsubscribe) => unsubscribe());
			window.subscribe();
			return !client.Messages.state.has(id) && window.quote()?.msg === 'latest quote';
		}, _id),
		true,
	);
	assert.deepEqual(requests, [{ rid: 'dm', body: { eventId: federation.eventId } }]);
	assert.equal(
		await bob.page.evaluate(() => {
			localStorage.setItem('Meteor.loginToken', 'changed');
			window.dispatchEvent(new StorageEvent('storage', { key: 'Meteor.loginToken' }));
			return window.quote()?.msg;
		}),
		undefined,
	);
});

test('Encrypted quotes: a server response cannot substitute another event, room or plaintext preview', async (t) => {
	const {
		clients: [alice, bob],
		events,
		relay,
	} = await personRoom(t);
	await alice.page.evaluate(() => window.text());
	relay.release();
	const original = { ...events[0], msg: '', u: { _id: 'alice', username: 'alice' }, ts: new Date(), _updatedAt: new Date() };
	const replies = {
		$room: { ...original, rid: 'elsewhere', federation: { ...original.federation, eventId: '$room' } },
		$plain: { ...original, e2e: 'done', matrixText: true, msg: 'not decrypted', federation: { ...original.federation, eventId: '$plain' } },
		$other: original,
		$hidden: { ...original, _hidden: true, federation: { ...original.federation, eventId: '$hidden' } },
		$deleted: null,
		[original.federation.eventId]: original,
	};
	const requests = [];
	await bob.page.route('**/federation.e2ee', (route) => {
		const { op, body } = route.request().postDataJSON();
		if (op !== 'quote') return route.fallback();
		requests.push(body.eventId);
		return route.fulfill({ json: { success: true, result: { message: replies[body.eventId] } } });
	});
	await bob.page.evaluate(async (ids) => {
		const client = await import('/client.js');
		window.previews = () => ids.map((id) => client.getMatrixQuote('dm', id)?.msg);
		for (const id of ids) client.subscribeMatrixQuote('dm', id, () => {});
	}, Object.keys(replies));
	await bob.page.waitForFunction(() => window.previews().at(-1) === 'private-text-no-downgrade', null, { timeout: 8000 });
	assert.deepEqual(await bob.page.evaluate(() => window.previews().slice(0, -1)), Array(5).fill(undefined));
	assert.deepEqual(requests.sort(), Object.keys(replies).sort());
});

test('Encrypted threads: delayed keys update thread-only history, preserve edits and redact on login change', async (t) => {
	const {
		clients: [alice, bob],
		events,
		relay,
	} = await personRoom(t);
	await alice.page.evaluate(() => window.text());
	const root = events[0];
	await alice.page.evaluate(async (root) => {
		const client = await import('/client.js');
		const room = await client.resolveMatrixRoom(client.Rooms.state.get('dm'));
		const current = () => client.Rooms.state.get('dm')._id === root.rid;
		room.attempt = { thread: { tmid: root._id, root: root.federation.eventId, previous: root.federation.eventId, tshow: false, current } };
		await client.sendMatrixText(room, crypto.randomUUID(), 'private-text-thread');
	}, root);
	const reply = { ...events[1], msg: '', u: { _id: 'alice', username: 'alice' } };
	assert.equal(reply.tmid, root._id);
	assert.equal(reply.content['m.relates_to'].event_id, root.federation.eventId);
	await alice.page.evaluate(async (target) => {
		const client = await import('/client.js');
		await client.sendMatrixEdit(
			await client.resolveMatrixRoom(client.Rooms.state.get('dm')),
			crypto.randomUUID(),
			'private-text-edit',
			target,
			window,
		);
	}, reply.federation.eventId);
	const replacement = { ...events[2].federation, content: events[2].content };
	assert.equal(replacement.content['m.relates_to'].event_id, reply.federation.eventId);
	assert(!JSON.stringify(events).includes('private-text-'));
	reply.federation = { ...reply.federation, replacement, replacementRevision: 1 };
	const pending = await bob.page.evaluate(
		async ({ root, reply }) => {
			const client = await import('/client.js');
			const key = ['rooms', 'dm', 'threads', root._id, 'messages'];
			const main = ['rooms', 'dm', 'threads', root._id, 'main-message'];
			client.queryClient.setQueryData(main, await window.receive(root));
			const message = await window.receive(reply);
			client.queryClient.setQueryData(key, { pages: [{ items: [message], itemCount: 1 }], pageParams: [0] });
			window.thread = () => client.queryClient.getQueryData(key)?.pages[0].items[0];
			window.root = () => client.queryClient.getQueryData(main);
			window.wake = client.wakeMatrix;
			return message.e2e;
		},
		{ root, reply },
	);
	assert.equal(pending, 'pending');
	relay.release();
	await bob.page.evaluate(() => window.wake());
	await bob.page.waitForFunction(() => window.thread()?.e2e === 'done' && window.root()?.e2e === 'done', null, { timeout: 8000 });
	assert.deepEqual(await bob.page.evaluate(() => [window.thread().tmid, window.thread().msg]), [root._id, 'private-text-edit']);
	const receive = (tmid) => bob.page.evaluate(async (reply) => (await window.receive(reply)).e2e, { ...reply, tmid });
	assert.equal(await receive(undefined), 'done');
	assert.notEqual(await receive(reply._id), 'done');
	assert.deepEqual(
		await bob.page.evaluate(() => {
			localStorage.setItem('Meteor.loginToken', 'changed');
			window.dispatchEvent(new StorageEvent('storage', { key: 'Meteor.loginToken' }));
			return [window.thread()?.msg, window.root()?.msg];
		}),
		['', ''],
	);
});

test('Encrypted edits: the latest text replaces one original after delayed keys, reload and redaction', async (t) => {
	const {
		clients: [alice, bob],
		events,
		relay,
	} = await personRoom(t);
	await alice.page.evaluate(() => window.text());
	const original = { ...events[0], msg: '', u: { _id: 'alice', username: 'alice' } };
	const edit = (body) =>
		alice.page.evaluate(
			async ({ target, body }) => {
				const client = await import('/client.js');
				const room = await client.resolveMatrixRoom(client.Rooms.state.get('dm'));
				await client.sendMatrixEdit(room, crypto.randomUUID(), body, target, window);
			},
			{ target: original.federation.eventId, body },
		);
	const projection = (index) => {
		const { content, federation } = events[index];
		assert.deepEqual(content['m.relates_to'], { rel_type: 'm.replace', event_id: original.federation.eventId });
		const replacement = { ...federation, content };
		return { ...original, federation: { ...original.federation, replacement, replacementRevision: index } };
	};
	const display = (msg) =>
		bob.page.evaluate(async (message) => {
			const client = await import('/client.js');
			const result = await window.receive(message);
			client.Messages.state.store(result);
			return result;
		}, msg);
	await edit('private-text-revised');
	assert(!JSON.stringify(events).includes('private-text-'));
	const first = projection(1);
	assert.equal((await display(first)).e2e, 'pending');
	relay.release();
	await bob.page.evaluate(async () => {
		window.client = await import('/client.js');
		window.client.wakeMatrix();
	});
	await bob.page.waitForFunction((id) => window.client.Messages.state.get(id)?.msg === 'private-text-revised', original._id, {
		timeout: 10000,
	});
	const stored = await bob.page.evaluate(async (id) => {
		const { _id, editedAt, editedBy, matrixText, msg, e2e, matrixError } = (await import('/client.js')).Messages.state.get(id);
		return { _id, editedAt, editedBy, matrixText, msg, e2e, matrixError };
	}, original._id);
	assert.equal(stored._id, original._id);
	assert.equal(stored.msg, 'private-text-revised', `${stored.e2e}: ${stored.matrixError}`);
	assert.equal(stored.editedAt.getTime(), first.federation.replacement.originServerTs);
	assert.deepEqual(stored.editedBy, original.u);
	assert.equal(stored.matrixText, true);
	await edit('private-text-final');
	const second = projection(2);
	await bob.open();
	const loaded = await display(second);
	assert.equal(loaded.msg, 'private-text-final');
	assert.equal(loaded.federation.eventId, original.federation.eventId);
	assert.equal(loaded.editedAt.getTime(), second.federation.replacement.originServerTs);
	const bad = { ...second.federation.replacement, sender: '@other:rc2' };
	assert.notEqual((await display({ ...original, federation: { ...original.federation, replacement: bad } })).msg, loaded.msg);
	const restored = await display({ ...original, federation: { ...original.federation, replacementRevision: 3 } });
	assert.equal(restored.msg, 'private-text-no-downgrade');
	assert.equal(restored.editedAt, undefined);
});

test('Encrypted edits: lost acknowledgements reuse ciphertext only for the same target and draft', async (t) => {
	const {
		clients: [alice],
	} = await personRoom(t);
	const attempts = [];
	await alice.page.route('**/api/v1/chat.sendMessage', (route) => {
		attempts.push(route.request().postDataJSON().message);
		return route.abort();
	});
	for (const target of ['$one', '$one', '$two']) {
		await assert.rejects(
			alice.page.evaluate(async (target) => {
				const client = await import('/client.js');
				const context = await client.resolveMatrixRoom(client.Rooms.state.get('dm'));
				await client.sendMatrixEdit(context, crypto.randomUUID(), 'private-text-duplicate', target, window);
			}, target),
		);
	}
	assert.equal(attempts.length, 3);
	assert.deepEqual(attempts[1], attempts[0]);
	assert.notEqual(attempts[2]._id, attempts[0]._id);
	assert.notEqual(attempts[2].content.ciphertext, attempts[0].content.ciphertext);
	assert.equal(attempts[2].content['m.relates_to'].event_id, '$two');
	assert(!JSON.stringify(attempts).includes('private-text-duplicate'));
});

test('Person verification uses clear peer timeline controls only for the joined DM, current recipient and signed requesting device', async (t) => {
	const {
		clients: [rc, peer],
		timeline,
		signed,
	} = await personRoom(t);
	await peer.expect('requested', { type: 'requestRoom', timeline: true });
	const [request] = timeline.splice(0);
	const other = '@other:elsewhere';
	timeline.push(
		{ ...request, event_id: '$wrongSender', sender: other },
		{ ...request, event_id: '$expired', origin_server_ts: Date.now() - 601000 },
		{ ...request, event_id: '$wrongTo', content: { ...request.content, to: other } },
		{ ...request, event_id: '$missingDevice', content: { ...request.content, from_device: 'REMOVED' } },
	);
	await rc.expect('idle');
	timeline.push(request);
	assert.equal((await rc.page.evaluate(() => window.otherDm())).phase, 'idle');
	await rc.expect('incoming');
	await rc.expect('ready', 'accept');
	await peer.expect('ready');
	await peer.expect('waiting', 'sas');
	await rc.expect('waiting');
	await peer.expect('waiting');
	const left = await rc.expect('sas');
	const right = await peer.expect('sas');
	assert.deepEqual(left.emoji, right.emoji);
	await peer.step('confirm');
	const mac = timeline.find(({ type }) => type === 'm.key.verification.mac');
	mac.content.keys = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
	await rc.expect('cancelled', 'confirm');
	assert.deepEqual(signed, []);
});

async function finishComparison(first, second) {
	await first.step('confirm');
	await second.step('confirm');
	for (let i = 0; i < 4; i++) {
		const left = await first.step();
		const right = await second.step();
		if (left.verified && right.verified) break;
	}
	await first.expect('done');
	await second.expect('done');
}

for (const initiator of ['RC', 'peer']) {
	test(`Person verification handles explicit Element timeline SAS with ${initiator} initiating and no Megolm controls`, async (t) => {
		const {
			clients: [rc, peer],
			peers,
			compare,
			signed,
			timeline,
			events,
		} = await personRoom(t);
		if (initiator === 'peer') await compare(peer, rc, true);
		else await compare(rc, peer, true);
		assert.deepEqual(signed, []);
		await finishComparison(rc, peer);
		assert(timeline.some(({ type }) => type === 'm.key.verification.mac'));
		assert.deepEqual(events, []);
		assert.deepEqual(signed.sort(), peers);
		await rc.open();
		await rc.expect('done');
	});
}

test('Person verification on a replacement browser ignores a completed DM request after a second identity reset', async (t) => {
	const {
		clients: [peer, original],
		compare,
		openDevice,
		signed,
		timeline,
	} = await personRoom(t);
	await original.page.evaluate(() => window.reset());
	await compare(peer, original, true);
	await finishComparison(peer, original);
	const old = timeline[0].event_id;
	await original.page.close();
	const replacement = await openDevice(1, { pending: true });
	await replacement.page.evaluate(() => window.reset());
	await replacement.open();
	assert.equal((await replacement.expect('idle')).trustedIdentity, false);
	const fresh = await replacement.expect('requested', { type: 'requestRoom', timeline: true });
	assert.notEqual(fresh.flowId, old);
	assert.equal((await peer.expect('incoming')).flowId, fresh.flowId);
	await peer.expect('cancelled', 'cancel');
	await replacement.expect('cancelled');
	const retry = await peer.expect('requested', { type: 'requestRoom', timeline: true });
	assert.equal((await replacement.expect('incoming')).flowId, retry.flowId);
	assert.equal(signed.length, 2);
});

test('Person verification pins Element cancellation and retry and rejects clear controls for a Megolm request', async (t) => {
	const {
		clients: [rc, peer],
		peers,
		relay,
		events,
		timeline,
		signed,
	} = await personRoom(t);
	await rc.expect('requested', { type: 'requestRoom', timeline: true });
	assert.equal((await peer.expect('incoming')).timeline, true);
	await peer.expect('cancelled', 'cancel');
	assert.equal(timeline.at(-1).type, 'm.key.verification.cancel');
	await rc.expect('cancelled');
	assert.deepEqual(events, []);
	await rc.expect('requested', 'requestRoom');
	relay.release();
	timeline.push({
		type: 'm.key.verification.cancel',
		event_id: '$wrongTransport',
		sender: peers[1],
		origin_server_ts: Date.now(),
		content: {
			'code': 'm.user',
			'reason': 'Cancelled',
			'm.relates_to': { rel_type: 'm.reference', event_id: events.at(-1).federation.eventId },
		},
	});
	await rc.expect('requested');
	await peer.expect('incoming');
	await peer.expect('cancelled', 'cancel');
	assert.equal(events.length, 2);
	await rc.expect('cancelled');
	assert.deepEqual(signed, []);
});

for (const stage of ['request', 'SAS']) {
	test(`Person verification expires an unfinished Element ${stage} locally and can retry without a late control`, async (t) => {
		const {
			clients: [a, b],
			compare,
			timeline,
			signed,
		} = await personRoom(t);
		if (stage === 'request') {
			await a.expect('requested', { type: 'requestRoom', timeline: true });
			await b.expect('incoming');
		} else {
			await compare(a, b, true);
		}
		const expired = new Date(Date.now() + 601000);
		const lastEvent = timeline.at(-1);
		for (const client of [a, b]) {
			await client.page.clock.setFixedTime(expired);
			await client.expect('cancelled', stage === 'request' ? 'poll' : 'confirm');
			assert.equal(timeline.at(-1), lastEvent, 'sent a control for a root no longer admitted by the signed timeline');
		}
		assert.deepEqual(signed, []);
		for (const client of [a, b]) await client.page.clock.setFixedTime(new Date());
		await compare(b, a, true);
		await a.expect('cancelled', 'cancel');
		assert.equal(timeline.at(-1).type, 'm.key.verification.cancel');
		await b.expect('cancelled');
	});
}

for (const role of ['initiator', 'responder']) {
	test(`Person verification cancels interrupted signed SAS on ${role} reload and compares afresh`, async (t) => {
		const {
			clients: [a, b],
			compare,
			timeline,
			signed,
			peers,
		} = await personRoom(t);
		const [reloaded, other] = role === 'initiator' ? [a, b] : [b, a];
		await compare(a, b, true);
		const old = (await reloaded.expect('sas')).flowId;
		const sibling = await reloaded.follower();
		assert.equal(sibling.phase, 'sas');
		assert.equal(sibling.flowId, old);
		await reloaded.open();
		await reloaded.page.evaluate(() => window.otherDm());
		assert(!timeline.some(({ type }) => type === 'm.key.verification.cancel'));
		await reloaded.expect('cancelled');
		assert.equal(timeline.at(-1).type, 'm.key.verification.cancel');
		assert.equal(timeline.at(-1).content['m.relates_to'].event_id, old);
		await other.expect('cancelled', 'confirm');
		await reloaded.open();
		await reloaded.expect('idle');
		assert.equal(timeline.filter(({ type }) => type === 'm.key.verification.cancel').length, 1);
		await compare(reloaded, other, true);
		const fresh = await reloaded.expect('sas', { type: 'confirm', flowId: old });
		assert.notEqual(fresh.flowId, old);
		assert(!timeline.some(({ type }) => type === 'm.key.verification.mac'));
		assert.deepEqual(signed, []);
		await other.step('confirm');
		await reloaded.step('confirm');
		for (let i = 0; i < 4; i++) {
			const left = await a.step();
			const right = await b.step();
			if (left.verified && right.verified) break;
		}
		await a.expect('done');
		await b.expect('done');
		assert.deepEqual(signed.sort(), peers);
		await reloaded.open();
		await reloaded.expect('done');
		assert.equal(timeline.filter(({ type }) => type === 'm.key.verification.cancel').length, 1);
	});
}

test('Person verification never cancels an unanswered or expired signed request on reload', async (t) => {
	const {
		clients: [a, b],
		timeline,
		signed,
	} = await personRoom(t);
	const request = await a.expect('requested', { type: 'requestRoom', timeline: true });
	await b.expect('incoming');
	await b.open();
	assert.equal((await b.expect('incoming')).flowId, request.flowId);
	await b.expect('ready', 'accept');
	await a.expect('ready');
	await b.open();
	await b.page.clock.setFixedTime(new Date(Date.now() + 601000));
	await b.step();
	assert(!timeline.some(({ type }) => type === 'm.key.verification.cancel'));
	assert.deepEqual(signed, []);
});

test('Person verification discards an interrupted signed comparison if the peer changed identity', async (t) => {
	const {
		clients: [a, b],
		compare,
		timeline,
		signed,
	} = await personRoom(t);
	await compare(a, b, true);
	await b.page.evaluate(() => window.reset());
	await a.open();
	await a.step();
	assert(!timeline.some(({ type }) => type === 'm.key.verification.cancel'));
	await compare(b, a, true);
	assert.deepEqual(signed, []);
});

test('Person verification arbitrates crossed signed requests without implicit acceptance or a stale comparison', async (t) => {
	const {
		clients: [a, b],
		cross,
		signed,
		timeline,
		peers,
	} = await personRoom(t);
	const [winner, loser] = await cross();
	assert.equal((await a.expect('requested')).flowId, winner);
	const incoming = await b.expect('incoming', { type: 'accept', flowId: loser });
	assert.equal(incoming.flowId, winner);
	assert.equal(incoming.timeline, true);
	assert.equal((await a.expect('requested')).flowId, winner);
	assert(!timeline.some(({ type }) => type === 'm.key.verification.ready'));
	await b.expect('ready', 'accept');
	await a.expect('ready');
	await a.expect('waiting', 'sas');
	await b.expect('waiting');
	await a.expect('waiting');
	const right = await b.expect('sas');
	const left = await a.expect('sas');
	assert.deepEqual(left.emoji, right.emoji);
	assert.deepEqual(signed, []);
	await b.step('confirm');
	await a.step('confirm');
	for (let i = 0; i < 4; i++) {
		const one = await a.step();
		const two = await b.step();
		if (one.verified && two.verified) break;
	}
	await a.expect('done');
	await b.expect('done');
	assert.deepEqual(signed.sort(), peers);
	await a.open();
	await b.open();
	await a.expect('done');
	await b.expect('done');
});

test('Person verification resolves simultaneous SAS starts without granting trust before both confirmations', async (t) => {
	const {
		clients: [a, b],
		timeline,
		peers,
		signed,
	} = await personRoom(t);
	await a.expect('requested', { type: 'requestRoom', timeline: true });
	await b.expect('incoming');
	await b.expect('ready', 'accept');
	await a.expect('ready');
	await a.expect('waiting', 'sas');
	const [held] = timeline.splice(-1);
	await b.expect('waiting', 'sas');
	timeline.push(held);
	assert.equal(timeline.filter(({ type }) => type === 'm.key.verification.start').length, 2);
	for (let i = 0; i < 4; i++) {
		const left = await a.step();
		const right = await b.step();
		if (left.phase === 'sas' && right.phase === 'sas') break;
	}
	const left = await a.expect('sas');
	const right = await b.expect('sas');
	assert.equal(left.emoji.length, 7);
	assert.deepEqual(left.emoji, right.emoji);
	await b.step('confirm');
	assert.deepEqual(signed, []);
	await a.step('confirm');
	for (let i = 0; i < 4; i++) {
		const one = await a.step();
		const two = await b.step();
		if (one.verified && two.verified) break;
	}
	await a.expect('done');
	await b.expect('done');
	assert.deepEqual(signed.sort(), peers);
});

test('Person verification honors both remote crossed cancellations and allows one clean explicit restart', async (t) => {
	const {
		clients: [a, b],
		cross,
		timeline,
		signed,
	} = await personRoom(t);
	const roots = await cross();
	await b.expect('cancelled', 'cancel');
	await b.expect('incoming');
	await b.expect('cancelled', 'cancel');
	const cancellations = timeline.filter(({ type }) => type === 'm.key.verification.cancel');
	assert.equal(cancellations.length, 2);
	await a.expect('cancelled');
	const retry = await a.expect('requested', { type: 'requestRoom', timeline: true });
	assert(!roots.includes(retry.flowId));
	assert.equal((await b.expect('incoming')).flowId, retry.flowId);
	await b.expect('ready', 'accept');
	await a.expect('ready');
	await b.expect('waiting', 'sas');
	await a.expect('waiting');
	await b.expect('waiting');
	const left = await a.expect('sas');
	for (const event of cancellations) timeline.push({ ...event, event_id: `$late${timeline.length}`, origin_server_ts: Date.now() });
	const right = await b.expect('sas');
	assert.deepEqual(left.emoji, right.emoji);
	assert.equal((await a.expect('sas')).flowId, retry.flowId);
	await a.expect('cancelled', 'cancel');
	await a.open();
	await a.expect('idle');
	assert.deepEqual(signed, []);
});

test('Person verification honors a peer cancellation during reload and retains its immediate signed retry', async (t) => {
	const {
		clients: [a, b],
		compare,
		timeline,
		signed,
	} = await personRoom(t);
	await compare(a, b, true);
	await a.open();
	await b.expect('cancelled', 'cancel');
	const fresh = await b.expect('requested', { type: 'requestRoom', timeline: true });
	assert.equal((await a.expect('incoming')).flowId, fresh.flowId);
	assert.equal(timeline.filter(({ type }) => type === 'm.key.verification.cancel').length, 1);
	await a.expect('ready', 'accept');
	await b.expect('ready');
	assert.deepEqual(signed, []);
});

test('Person verification recovers a lost SAS accept after reload without another request or another comparison', async (t) => {
	const {
		clients: [a, b],
		timeline,
		signed,
	} = await personRoom(t);
	const root = await a.expect('requested', { type: 'requestRoom', timeline: true });
	await b.expect('incoming');
	await b.open();
	assert.equal((await b.expect('incoming')).flowId, root.flowId);
	await b.expect('ready', 'accept');
	await a.expect('ready');
	await a.expect('waiting', 'sas');
	const attempts = [];
	await b.page.route('**/federation.e2ee', (route) => {
		const { op, body } = route.request().postDataJSON();
		if (op === 'verificationSend' && body.type === 'm.key.verification.accept') {
			attempts.push(body);
			if (attempts.length === 1) return route.abort('connectionreset');
		}
		return route.fallback();
	});
	await b.expect('waiting');
	await a.expect('waiting');
	const right = await b.expect('sas');
	const left = await a.expect('sas');
	assert.equal(right.flowId, root.flowId);
	assert.equal(right.emoji.length, 7);
	assert.deepEqual(right.emoji, left.emoji);
	assert.equal(attempts.length, 2);
	assert.deepEqual(attempts[0], attempts[1]);
	assert.equal(timeline.filter(({ type }) => type === 'm.key.verification.accept').length, 1);
	assert.deepEqual(signed, []);
});

test('Person verification does not replay a rejected SAS control or a request with an unknown result', async (t) => {
	const {
		clients: [a, b],
		timeline,
		signed,
	} = await personRoom(t);
	let attempts = 0;
	await a.page.route('**/federation.e2ee', (route) => {
		const { op, body } = route.request().postDataJSON();
		if (op !== 'verificationSend') return route.fallback();
		attempts++;
		if (body.type === 'm.room.message') return route.abort('connectionreset');
		return route.fulfill({ status: 403, json: { success: false, error: 'Forbidden' } });
	});
	await assert.rejects(a.step({ type: 'requestRoom', timeline: true }), /Failed to fetch/);
	assert.equal(attempts, 1);
	await b.expect('requested', { type: 'requestRoom', timeline: true });
	await a.expect('incoming');
	await assert.rejects(a.step('accept'));
	assert.equal(attempts, 2);
	assert.equal(timeline.length, 1);
	assert.deepEqual(signed, []);
});

test('Person verification abandons a persistently lost handshake and lets the peer restart', async (t) => {
	const {
		clients: [a, b],
		timeline,
		signed,
	} = await personRoom(t);
	await a.expect('requested', { type: 'requestRoom', timeline: true });
	await b.expect('incoming');
	await b.expect('ready', 'accept');
	await a.expect('ready');
	await a.expect('waiting', 'sas');
	let attempts = 0;
	await b.page.route('**/federation.e2ee', (route) => {
		const { op, body } = route.request().postDataJSON();
		if (op === 'verificationSend' && body.type === 'm.key.verification.accept') {
			attempts++;
			return route.abort('connectionreset');
		}
		return route.fallback();
	});
	await assert.rejects(b.step(), /Failed to fetch/);
	await b.expect('cancelled');
	await a.expect('cancelled');
	assert.equal(attempts, 2);
	assert.equal(timeline.at(-1).type, 'm.key.verification.cancel');
	await a.expect('requested', { type: 'requestRoom', timeline: true });
	await b.expect('incoming');
	assert.deepEqual(signed, []);
});

test('Person verification keeps a completed retry trusted when Element cancels both transactions after done', async (t) => {
	const {
		clients: [a, b],
		peers,
		compare,
		timeline,
		signed,
	} = await personRoom(t);
	await compare(a, b, true);
	await a.expect('cancelled', 'mismatch');
	await b.expect('cancelled');
	await compare(a, b, true);
	const roots = timeline.filter(({ type }) => type === 'm.room.message');
	const cancel = (request) =>
		timeline.push({
			type: 'm.key.verification.cancel',
			event_id: `$late${timeline.length}`,
			sender: peers[1],
			origin_server_ts: Date.now(),
			content: { 'code': 'm.user', 'reason': 'Cancelled', 'm.relates_to': { rel_type: 'm.reference', event_id: request.event_id } },
		});
	await a.step('confirm');
	await b.step('confirm');
	await a.step();
	await b.step();
	assert.equal(timeline.filter(({ type }) => type === 'm.key.verification.done').length, 2);
	for (const root of roots) cancel(root);
	await a.expect('done');
	await b.expect('done');
	await a.open();
	assert.equal((await a.expect('done')).trustedIdentity, true);
	await compare(b, a, true);
	for (const root of roots) cancel(root);
	assert.equal((await a.expect('sas')).flowId, timeline.findLast(({ type }) => type === 'm.room.message').event_id);
	assert.deepEqual(signed.sort(), peers);
});

test('Person verification refuses an obsolete confirmation after another tab replaces the comparison', async (t) => {
	const {
		clients: [a, b],
		compare,
		signed,
		timeline,
	} = await personRoom(t);
	await compare(a, b, true);
	const older = (await a.expect('sas')).flowId;
	await a.expect('cancelled', 'cancel');
	await b.expect('cancelled');
	await compare(b, a, true);
	const pending = await a.expect('sas', { type: 'confirm', flowId: older });
	assert(older && pending.flowId && older !== pending.flowId);
	await a.expect('sas', { type: 'confirm' });
	await a.expect('sas', { type: 'mismatch', flowId: older });
	assert(!timeline.some(({ type }) => type === 'm.key.verification.mac'));
	assert.deepEqual(signed, []);
});

test('Person verification retains a retry sent before cancellation was polled', async (t) => {
	const {
		clients: [a, b],
		compare,
		events,
	} = await personRoom(t);
	await compare(a, b);
	await b.expect('cancelled', 'cancel');
	await b.expect('requested', 'requestRoom');
	await a.expect('cancelled');
	const retry = await a.expect('incoming');
	assert.equal(retry.flowId, events.at(-1).federation.eventId);
	await a.expect('ready', 'accept');
	await b.expect('ready');
});

for (const observe of ['after the comparison deadline', 'after reload with a changed identity']) {
	test(`Person verification reconciles a persisted signature ${observe}`, async (t) => {
		const {
			clients: [a, b],
			compare,
			signed,
			peers,
			relay,
		} = await personRoom(t);
		const reload = observe.startsWith('after reload');
		if (reload) {
			await a.page.evaluate(() => window.text());
			relay.release();
			await b.step();
			await b.page.evaluate(() => window.reset());
			assert.deepEqual((await a.page.evaluate(() => window.inspect())).changed, [peers[1]]);
		}
		await compare(a, b, true);
		await a.step('confirm');
		await b.step('confirm');
		let state;
		for (let i = 0; i < 3 && !signed.includes(peers[0]); i++) {
			state = await a.step();
			if (!signed.includes(peers[0])) await b.step();
		}
		assert(signed.includes(peers[0]));
		assert.equal(state.phase, 'waiting');
		if (reload) await a.open();
		else await a.page.clock.setFixedTime(new Date(Date.now() + 601000));
		await a.expect('done');
		assert.deepEqual((await a.page.evaluate(() => window.inspect())).changed, []);
		assert.equal(signed.filter((id) => id === peers[0]).length, 1);
	});
}

test('Person verification keeps an unanswered request available on reload but never revives a declined one', async (t) => {
	const {
		clients: [a, b],
		relay,
		events,
	} = await personRoom(t);
	await a.expect('requested', 'requestRoom');
	relay.release();
	const request = events.at(-1);
	await b.expect('incoming');
	const replay = async () => {
		await b.open();
		await b.page.evaluate((event) => window.receive(event), request);
	};
	await replay();
	await b.expect('incoming');
	await b.expect('cancelled', 'cancel');
	await replay();
	await b.expect('idle');
});

for (const reopen of [true, false]) {
	test(`Person verification accepts a replacement identity request ${reopen ? 'after reload' : 'immediately'} without a stale confirmation`, async (t) => {
		const {
			clients: [a, b],
			compare,
			signed,
		} = await personRoom(t);
		await compare(a, b);
		await b.page.evaluate(() => window.reset());
		if (reopen) await b.open();
		await b.expect('requested', 'requestRoom');
		await a.expect('incoming', 'confirm');
		await a.expect('ready', 'accept');
		await b.expect('ready');
		assert.deepEqual(signed, []);
	});
}

test('Person verification buffers a start decrypted before ready and displays the same SAS descriptions', async (t) => {
	const {
		clients: [a, b],
		relay,
		events,
	} = await personRoom(t);
	await a.expect('requested', 'requestRoom');
	relay.release();
	await b.expect('incoming');
	await b.expect('ready', 'accept');
	await b.expect('waiting', 'sas');
	const pending = await a.page.evaluate(async (event) => {
		await window.receive(event);
		return window.verify('poll');
	}, events.at(-1));
	assert.equal(pending.phase, 'requested');
	await a.expect('waiting');
	await b.expect('waiting');
	const left = await a.expect('sas');
	const right = await b.expect('sas');
	assert.deepEqual(left.emoji, right.emoji);
	assert.equal(left.emojiDescriptions?.length, 7);
	assert(left.emojiDescriptions.every((description) => /^[A-Za-z]/.test(description)));
	assert.deepEqual(left.emojiDescriptions, right.emojiDescriptions);
});

test('Person verification uses encrypted DM events in either direction and persists signed trust', async (t) => {
	const { clients, peers, events, signed, compare } = await personRoom(t);
	const [a, b] = clients;
	await compare(a, b);
	await a.expect('cancelled', 'mismatch');
	await b.expect('cancelled');
	await b.expect('requested', 'requestRoom');
	await a.expect('incoming');
	await a.expect('cancelled', 'cancel');
	await b.expect('cancelled');
	await a.expect('requested', 'requestRoom');
	await a.page.clock.setFixedTime(new Date(Date.now() + 601000));
	await a.expect('cancelled');
	await a.page.clock.setFixedTime(new Date());
	await b.expect('cancelled');
	assert.deepEqual(signed, []);
	await assert.rejects(
		a.page.evaluate(() => window.verify('requestRoom', '@else:rc2')),
		/direct room/i,
	);
	await assert.rejects(
		a.page.evaluate(() => window.verify('requestRoom', undefined, 'p')),
		/direct room/i,
	);
	for (const [first, second] of [
		[b, a],
		[a, b],
	]) {
		if (first === a) {
			await b.page.evaluate(() => window.reset());
			assert.deepEqual((await a.page.evaluate(() => window.inspect())).changed, [peers[1]]);
			await assert.rejects(
				a.page.evaluate(() => window.text()),
				/identity/i,
			);
		}
		await compare(first, second);
		if (first === a)
			await assert.rejects(
				a.page.evaluate(() => window.text()),
				/identity/i,
			);
		await first.step('confirm');
		await second.step('confirm');
		for (let i = 0; i < 4; i++) {
			const left = await first.step();
			const right = await second.step();
			if (left.verified && right.verified) break;
		}
		await first.expect('done');
		await second.expect('done');
		for (const client of clients) {
			await client.open();
			const incoming = events.findLast((event) => event.federation.sender === peers[1] && !event.content['m.relates_to']);
			if (client === a) await client.page.evaluate((event) => window.receive(event), incoming);
			assert.equal((await client.expect('done')).verified, true);
			assert((await client.page.evaluate(() => window.inspect())).devices.every((device) => device.verified));
		}
	}
	assert.deepEqual([...new Set(signed)].sort(), peers);
	const verificationSession = events.findLast((event) => event.federation.sender === peers[0]).content.session_id;
	await a.page.evaluate(() => window.text());
	assert.notEqual(events.at(-1).content.session_id, verificationSession);
});

test('Matrix diagnostics coalesce follower-only history failures in the opted-in owner', async (t) => {
	const relay = directory();
	const userId = '@reader:rc1';
	const reports = [];
	let diagnostics = true;
	const { browser, routeRequest } = await openClient(t, (path, params) => {
		const success = (result) => ({ success: true, result });
		if (path === '/v1/federation.e2ee.diagnostics') {
			reports.push(params);
			return success({});
		}
		const { op, deviceId, body } = params;
		if (op === 'info') return success({ userId, status: relay.status(userId, deviceId), diagnostics });
		if (op === 'readInfo')
			return success({
				userId,
				roomId: '!private:rc1',
				peers: [userId],
				encryption: { algorithm: 'm.megolm.v1.aes-sha2' },
				deviceRevision: 'a'.repeat(64),
				audience: 'b'.repeat(64),
			});
		return success(relay.request(userId, deviceId, op, body));
	});
	const context = await browser.newContext();
	await context.route('**/*', routeRequest);
	const owner = await context.newPage();
	await owner.goto('https://matrix.test/');
	await owner.evaluate(async () => {
		localStorage.setItem('Meteor.userId', 'reader');
		localStorage.setItem('Meteor.loginToken', 'disposable-browser-session');
		window.client = await import('/client.js');
		window.retries = 0;
		const { decrypt } = window.client.MatrixDevice.prototype;
		window.client.MatrixDevice.prototype.decrypt = async function (...args) {
			try {
				return await decrypt.apply(this, args);
			} finally {
				if (args[2] === false) window.retries++;
			}
		};
		window.stopMatrix = window.client.startMatrix(true);
		await window.client.listMatrixDevices();
	});
	await owner.clock.install();
	const followers = await Promise.all(
		[0, 1].map(async (index) => {
			const tab = await context.newPage();
			await tab.goto('https://matrix.test/');
			await tab.evaluate(async (index) => {
				window.client = await import('/client.js');
				window.stopMatrix = window.client.startMatrix(true);
				window.client.Rooms.state.store({
					_id: 'private',
					t: 'd',
					federated: true,
					federation: {
						version: 1,
						mrid: '!private:rc1',
						encryption: { algorithm: 'm.megolm.v1.aes-sha2' },
					},
				});
				const pending = await window.client.onClientMessageReceived({
					_id: `pending${index}`,
					rid: 'private',
					t: 'e2e',
					e2e: 'pending',
					ts: new Date(),
					content: { algorithm: 'm.megolm.v1.aes-sha2', ciphertext: 'private-marker' },
					federation: { sender: '@peer:rc2', eventId: `$pending${index}` },
				});
				window.client.Messages.state.store(pending);
			}, index);
			return tab;
		}),
	);
	const retry = async () => {
		const before = await owner.evaluate(() => {
			window.client.wakeMatrix();
			return window.retries;
		});
		await owner.waitForFunction((before) => window.retries >= before + 2, before, { timeout: 5000 });
	};
	await Promise.all([owner.waitForResponse('**/federation.e2ee.diagnostics', { timeout: 5000 }), retry()]);
	assert.deepEqual(reports, [{ decryptFailed: true }]);

	// An account check in a follower must not give it a separate reporting window.
	await followers[0].evaluate(() => window.client.listMatrixDevices());
	await retry();
	await owner.clock.runFor(2000);
	assert.deepEqual(reports, [{ decryptFailed: true }]);
	diagnostics = false;
	await retry();
	await owner.clock.fastForward(61_000);
	await retry();
	assert.deepEqual(reports, [{ decryptFailed: true }]);
	await context.close();
});

test('Matrix diagnostics coalesce stalled backups and post-sync decryption failures only while opted in', async (t) => {
	const relay = directory();
	const userId = '@reader:rc1';
	const reports = [];
	let diagnostics = false;
	let stalled = false;
	const { page } = await openClient(t, (path, params) => {
		const success = (result) => ({ success: true, result });
		if (path === '/v1/federation.e2ee.diagnostics') {
			reports.push(params);
			return success({});
		}
		const { op, deviceId, body } = params;
		if (op === 'info') return success({ userId, status: relay.status(userId, deviceId), diagnostics });
		if (op === 'readInfo')
			return success({
				userId,
				roomId: '!private:rc1',
				peers: [userId],
				encryption: { algorithm: 'm.megolm.v1.aes-sha2' },
				deviceRevision: 'a'.repeat(64),
				audience: 'b'.repeat(64),
			});
		if (op === 'backupStatus' && stalled) return success({ error: 'private-marker' });
		return success(relay.request(userId, deviceId, op, body));
	});
	await page.goto('https://matrix.test/');
	await page.evaluate(async () => {
		localStorage.setItem('Meteor.userId', 'reader');
		localStorage.setItem('Meteor.loginToken', 'disposable-browser-session');
		window.client = await import('/client.js');
		window.stopMatrix = window.client.startMatrix(true);
		await window.client.listMatrixDevices();
		await window.client.setupMatrixRecovery();
		window.client.Rooms.state.store({
			_id: 'private',
			t: 'd',
			federated: true,
			federation: {
				version: 1,
				mrid: '!private:rc1',
				encryption: { algorithm: 'm.megolm.v1.aes-sha2' },
			},
		});
		window.failBackup = async () => {
			for (let i = 0; i < 8; i++) {
				const failed = await window.client.backupMatrixKeys().then(
					() => false,
					() => true,
				);
				if (!failed) throw new Error('Expected backup failure');
			}
		};
	});
	stalled = true;
	await page.evaluate(() => window.failBackup());
	assert.deepEqual(reports, []);
	diagnostics = true;
	const submitted = page.waitForResponse('**/federation.e2ee.diagnostics', { timeout: 5000 });
	await page.evaluate(async () => {
		await window.failBackup();
		for (let i = 0; i < 3; i++) {
			const message = await window.client.onClientMessageReceived({
				_id: `pending${i}`,
				rid: 'private',
				t: 'e2e',
				e2e: 'pending',
				ts: new Date(),
				content: { algorithm: 'm.megolm.v1.aes-sha2', ciphertext: 'private-marker' },
				federation: { sender: '@peer:rc2', eventId: `$pending${i}` },
			});
			window.client.Messages.state.store(message);
		}
		window.client.wakeMatrix();
	});
	await submitted;
	assert.deepEqual(reports, [{ backupStalled: true, decryptFailed: true }]);
	await page.evaluate(() => window.stopMatrix());
});

test(
	'Own identity reset: the requesting tab can reload or cancel without blocking the owner or losing keys',
	{ timeout: 30000 },
	async (t) => {
		const {
			clients: [{ page: owner, routeRequest }, { page: peer }],
			peers,
			relay,
			events,
		} = await personRoom(t);
		const { currentDeviceId, devices } = await owner.evaluate(() => window.readStatus());
		const caller = await owner.context().newPage();
		await caller.route('**/*', routeRequest);
		await caller.goto('https://matrix.test/');
		const connect = async () => {
			const id = await caller.evaluate(async () => {
				window.client = await import('/client.js');
				window.client.startMatrix();
				return (await window.client.readMatrixDeviceStatus()).currentDeviceId;
			});
			assert.equal(id, currentDeviceId);
		};
		await connect();

		let held;
		const intercept = (route) => held.resolve(route);
		for (const tab of [owner, caller]) await tab.route('**/federation.e2ee.reset', intercept);
		const begin = async () => {
			held = Promise.withResolvers();
			const result = caller.evaluate(() => window.client.resetMatrixIdentity());
			const route = await Promise.race([held.promise, result]);
			assert.equal(route.request().method(), 'POST');
			assert(route.request().frame().page() === caller, 'the owner must not prompt for another tab’s password');
			return { route, result };
		};
		const checkDevice = async () => {
			const status = await owner.evaluate(() => window.readStatus());
			assert.deepEqual(status.devices, devices);
			assert.equal(status.canSign, true);
		};
		const deliver = async (from, to) => {
			const next = events.length;
			await from.evaluate(() => window.text());
			relay.release();
			const received = await to.evaluate((event) => window.receive(event), events[next]);
			assert.equal(received.msg, 'private-text-no-downgrade');
		};
		const exchange = async () => {
			await checkDevice();
			await deliver(peer, owner);
			await deliver(owner, peer);
		};

		const interrupted = await begin();
		await assert.rejects(
			owner.evaluate(() => window.reset()),
			/already in progress/,
		);
		await Promise.race([exchange(), interrupted.result]);
		await Promise.all([assert.rejects(interrupted.result), caller.reload()]);
		await connect();
		await checkDevice();
		await deliver(peer, owner);
		await interrupted.route.abort();

		const cancelled = await begin();
		await cancelled.route.fulfill({ status: 403, json: { success: false, error: 'Verification cancelled' } });
		await assert.rejects(cancelled.result);
		await checkDevice();
		await deliver(owner, peer);
		assert.deepEqual((await peer.evaluate(() => window.inspect())).changed, []);

		const confirmed = await begin();
		const { deviceId, body } = confirmed.route.request().postDataJSON();
		relay.request(peers[0], deviceId, 'resetIdentity', body);
		await Promise.all([assert.rejects(confirmed.result), caller.close()]);
		await confirmed.route.abort();
		await checkDevice();
		await owner.evaluate(() => window.text());
		assert.deepEqual((await peer.evaluate(() => window.inspect())).changed, [peers[0]]);
	},
);

test('Own identity reset: a reloaded tab alerts every tab before reopening its Rust store', async (t) => {
	const user = '@owner:rc1';
	const relay = directory();
	const { browser, routeRequest } = await openClient(t, (_, { op, deviceId, body }) => {
		const status = relay.status(user, deviceId);
		if (op === 'info') return { success: true, result: { userId: user, status, identityReset: status === 'revoked' } };
		return { success: true, result: relay.request(user, deviceId, op, body) };
	});
	const context = await browser.newContext();
	await context.route('**/*', routeRequest);
	const owner = await context.newPage();
	await owner.goto('https://matrix.test/');
	await owner.evaluate(async () => {
		localStorage.setItem('Meteor.userId', 'owner');
		localStorage.setItem('Meteor.loginToken', 'owner-login');
		const client = await import('/client.js');
		client.startMatrix();
		await client.listMatrixDevices();
	});
	const other = await context.newPage();
	await other.goto('https://matrix.test/');
	const listen = (page) =>
		page.evaluate(async () => {
			window.client = await import('/client.js');
			window.notices = [];
			window.client.onMatrixIdentityAlert((reason) => window.notices.push(reason));
			window.stopMatrix = window.client.startMatrix();
			window.client.Messages.state.store({
				_id: 'history',
				t: 'e2e',
				e2e: 'done',
				msg: 'previous',
				content: { algorithm: 'm.megolm.v1.aes-sha2' },
			});
		});
	await listen(other);
	await other.evaluate(() => window.client.readMatrixDeviceStatus());
	await owner.reload();
	await listen(owner);
	await other.exposeFunction('relay', (op, body) => relay.request(user, 'NEW', op, body));
	await other.evaluate(async (user) => {
		const replacement = await window.client.MatrixDevice.open(user, 'NEW', window.relay);
		await replacement.publish();
		const { body, master } = await replacement.stageIdentityReset();
		await window.relay('resetIdentity', body);
		await replacement.finishIdentityReset(master);
		await replacement.close();
	}, user);
	await assert.rejects(
		owner.evaluate(() => window.client.readMatrixDeviceStatus()),
		/revoked/,
	);
	for (const tab of [owner, other]) {
		await tab.waitForFunction(() => window.notices.length, null, { timeout: 3000 });
		await tab.waitForFunction(() => window.client.Messages.state.get('history').e2e === 'pending', null, { timeout: 3000 });
		const result = await tab.evaluate(async () => {
			const native = await window.client.onClientMessageReceived({ _id: 'normal', rid: 'ordinary', msg: 'still available' });
			window.stopMatrix();
			return { notices: window.notices, native: native.msg };
		});
		assert.deepEqual(result, { notices: ['reset'], native: 'still available' });
	}
	assert.equal(await owner.evaluate(() => localStorage.getItem('rc-matrix:last-device')), null);
});

test('Own signing change: a legacy sibling accepts only a valid first user-signing key and detects later removal', async (t) => {
	const user = '@legacy:rc1';
	const relay = directory({ failFirstSend: false });
	let published = false;
	const { page } = await openClient(t, () => assert.fail('unexpected REST request'));
	await page.exposeFunction('relay', (id, op, body) => {
		const result = relay.request(user, id, op, body);
		const keys = op === 'devices' ? result.keys : result;
		if (id !== 'MAIN' && keys.user_signing_keys?.[user]) {
			if (!published) delete keys.user_signing_keys[user];
			else if (id === 'INVALID') keys.user_signing_keys[user].signatures = {};
		}
		return result;
	});
	await page.goto('https://matrix.test/');
	const open = (id) =>
		page.evaluate(
			async ([user, id]) => {
				const { MatrixDevice } = await import('/client.js');
				const device = await MatrixDevice.open(user, id, (op, body) => window.relay(id, op, body));
				await device.publish();
				window[id] = device;
				return (await device.devices()).identityChanges;
			},
			[user, id],
		);
	await open('MAIN');
	assert.deepEqual(await open('SIBLING'), []);
	assert.deepEqual(await open('INVALID'), []);
	await page.evaluate(async () => {
		const { devices } = await window.MAIN.devices();
		await window.MAIN.approve('SIBLING', devices.find(({ deviceId }) => deviceId === 'SIBLING').fingerprint);
		for (const device of [window.MAIN, window.SIBLING, window.INVALID]) await device.close();
	});
	published = true;
	await page.reload();
	assert.deepEqual(await open('INVALID'), [user]);
	assert.deepEqual(await open('SIBLING'), []);
	const send = () => page.evaluate((user) => window.SIBLING.encrypt('!self:rc1', [user], 'private-text-legacy', undefined, 'joined'), user);
	assert.equal((await send()).algorithm, 'm.megolm.v1.aes-sha2');
	published = false;
	assert.deepEqual(await page.evaluate(async () => (await window.SIBLING.devices()).identityChanges), [user]);
	await assert.rejects(send(), /signing identity changed/);
});

test('Revocation: warn the user even when retirement removes the device before the next status render', async (t) => {
	const userId = '@sibling:rc1';
	const relay = directory();
	let revoked = false;
	const { page } = await openClient(t, (_, { op, deviceId, body }) => {
		if (op === 'info') return { success: true, result: { userId, status: revoked ? 'revoked' : relay.status(userId, deviceId) } };
		return { success: true, result: relay.request(userId, deviceId, op, body) };
	});
	await page.goto('https://matrix.test/');
	await page.evaluate(async () => {
		localStorage.setItem('Meteor.userId', 'sibling');
		localStorage.setItem('Meteor.loginToken', 'sibling-login');
		const client = await import('/client.js');
		window.notices = [];
		client.onMatrixIdentityAlert((reason) => window.notices.push(reason));
		window.client = client;
		window.stopMatrix = client.startMatrix();
		await client.listMatrixDevices();
	});
	revoked = true;
	await assert.rejects(
		page.evaluate(() => window.client.readMatrixDeviceStatus()),
		/revoked/,
	);
	assert.deepEqual(
		await page.evaluate(() => {
			window.stopMatrix();
			return { notices: window.notices, device: localStorage.getItem('rc-matrix:last-device') };
		}),
		{ notices: ['revoked'], device: null },
	);
});

test('Own identity reset: a revoked Meteor login keeps the reason for the prompt, not access to Matrix keys', async (t) => {
	const userId = '@sibling:rc1';
	const relay = directory();
	let reset = false;
	const { page } = await openClient(t, (_, { op, deviceId, body }) => {
		const status = reset ? 'revoked' : relay.status(userId, deviceId);
		if (op === 'info') return { success: true, result: { userId, status, identityReset: reset } };
		assert(!reset, 'a retired login attempted a Matrix operation');
		return { success: true, result: relay.request(userId, deviceId, op, body) };
	});
	await page.goto('https://matrix.test/');
	await page.evaluate(async () => {
		localStorage.setItem('Meteor.userId', 'sibling');
		localStorage.setItem('Meteor.loginToken', 'sibling-login');
		const client = await import('/client.js');
		window.client = client;
		window.stopMatrix = client.startMatrix();
		await client.listMatrixDevices();
	});
	reset = true;
	const result = await page.evaluate(async () => {
		const { readMatrixDeviceStatus, listMatrixDevices, MatrixDeviceRevokedError, onClientMessageReceived } = window.client;
		const reasons = [];
		for (const read of [readMatrixDeviceStatus, listMatrixDevices]) {
			try {
				await read();
			} catch (error) {
				if (!(error instanceof MatrixDeviceRevokedError)) throw error;
				reasons.push(error.identityReset);
			}
		}
		const native = await onClientMessageReceived({ _id: 'normal', rid: 'ordinary', msg: 'still available' });
		window.stopMatrix();
		return { reasons, native: native.msg };
	});
	assert.deepEqual(result, { reasons: [true, true], native: 'still available' });
});

test('Own signing change before a first send: prompt survives reload and only trusted self-verification resumes sharing', async (t) => {
	const user = '@me:rc1';
	const peer = '@other:hs1';
	const previous = directory({ failFirstSend: false });
	const current = directory({ failFirstSend: false });
	let uploaded;
	let switched = false;
	let shares = 0;
	const { page } = await openClient(t, () => assert.fail('unexpected REST request'));
	await page.exposeFunction('relay', (uid, id, op, body) => {
		if (op === 'upload' && id === 'A' && body.device_keys) uploaded = structuredClone(body);
		if (op === 'send') shares++;
		return (!switched && id === 'A' ? previous : current).request(uid, id, op, body);
	});
	const open = async () => {
		await page.goto('https://matrix.test/');
		await page.evaluate(
			async ([user, peer]) => {
				const { MatrixDevice } = await import('/client.js');
				const join = async (id, uid = user) => {
					const device = await MatrixDevice.open(uid, id, (op, body) => window.relay(uid, id, op, body));
					await device.publish();
					return device;
				};
				window.a = await join('A');
				window.b = await join('B');
				window.p = await join('REMOTE', peer);
				window.send = () => window.a.encrypt('!dm:rc1', [user, peer], 'private-text-own-identity');
				const displayed = {};
				window.step = async (name, type = 'poll') => {
					const result = await window[name].verification(user, { type, deviceId: 'B', flowId: displayed[name] });
					displayed[name] = result.flowId;
					return result;
				};
			},
			[user, peer],
		);
	};
	await open();
	const changes = () => page.evaluate(async () => (await window.a.devices()).identityChanges);
	assert.deepEqual(await changes(), []);
	current.request(user, 'A', 'upload', uploaded);
	switched = true;
	assert.deepEqual(await changes(), [user]);
	await page.evaluate(async () => {
		for (const d of [window.a, window.b, window.p]) await d.close();
	});
	await open();
	assert.deepEqual(await changes(), [user]);
	await page.evaluate(async () => {
		const { devices } = await window.b.devices();
		await window.b.approve('A', devices.find(({ deviceId }) => deviceId === 'A').fingerprint);
	});
	await assert.rejects(
		page.evaluate(() => window.send()),
		/identity/i,
	);
	assert.equal(shares, 0);
	const step = (name, type) => page.evaluate(([name, type]) => window.step(name, type), [name, type ?? 'poll']);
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
	assert.deepEqual(await changes(), [user]);
	await step('a', 'confirm');
	await step('b', 'confirm');
	for (let i = 0; i < 4; i++) {
		const left = await step('a');
		const right = await step('b');
		if (left.verified && right.verified) break;
	}
	assert.equal((await step('a')).verified, true);
	assert.deepEqual(await changes(), []);
	await page.evaluate(() => window.send());
	assert(shares > 0);
});

test('Own signing change: subkeys are pinned and a validated new recovery key restores a pending login', async (t) => {
	const user = '@recover:rc1';
	const previous = directory({ failFirstSend: false });
	const current = directory({ failFirstSend: false });
	let uploaded;
	let changed;
	const { page } = await openClient(t, () => assert.fail('unexpected REST request'));
	await page.exposeFunction('relay', (id, op, body) => {
		if (op === 'upload' && id === 'A' && body.device_keys) uploaded = structuredClone(body);
		if (changed === 'invalid-backup' && op === 'getRecovery') {
			const result = structuredClone(current.request(user, id, op, body));
			result.backup.auth_data.signatures = {};
			return result;
		}
		if (id !== 'A' || changed === 'reset' || changed === 'invalid-backup') return current.request(user, id, op, body);
		const result = previous.request(user, id, op, body);
		if (op === 'devices' && changed) result.keys[changed] = current.request(user, 'B', 'devices', {}).keys[changed];
		return result;
	});
	await page.goto('https://matrix.test/');
	await page.evaluate(async (user) => {
		const { MatrixDevice } = await import('/client.js');
		for (const id of ['A', 'B']) {
			window[id] = await MatrixDevice.open(user, id, (op, body) => window.relay(id, op, body));
			await window[id].publish();
		}
		window.oldKey = await window.A.setupRecovery();
		window.newKey = await window.B.setupRecovery();
		const { machine } = window.A;
		const original = (await machine.getIdentity(machine.userId)).masterKey;
		const version = (await machine.getBackupKeys()).backupVersion;
		window.originalTrust = async () => {
			const identity = await machine.getIdentity(machine.userId);
			const status = await machine.crossSigningStatus();
			return (
				identity.isVerified() &&
				identity.masterKey === original &&
				status.hasMaster &&
				status.hasSelfSigning &&
				status.hasUserSigning &&
				(await machine.getBackupKeys()).backupVersion === version
			);
		};
	}, user);
	changed = 'user_signing_keys';
	const list = () => page.evaluate(() => window.A.devices());
	assert.deepEqual((await list()).identityChanges, [user]);
	assert.equal((await list()).canSign, false);
	current.request(user, 'A', 'upload', uploaded);
	changed = 'reset';
	await assert.rejects(
		page.evaluate(() => window.A.recover(window.oldKey)),
		/Incorrect Matrix recovery key/,
	);
	assert.equal(await page.evaluate(() => window.originalTrust()), true);
	changed = 'invalid-backup';
	await assert.rejects(
		page.evaluate(() => window.A.recover(window.newKey)),
		/Invalid Matrix backup signature/,
	);
	assert.equal(await page.evaluate(() => window.originalTrust()), true);
	assert.deepEqual((await list()).identityChanges, [user]);
	assert.equal(current.status(user, 'A'), 'pending');
	changed = 'reset';
	await page.evaluate(() => window.A.recover(window.newKey));
	assert.deepEqual((await list()).identityChanges, []);
	assert.equal(current.status(user, 'A'), 'active');
	assert.equal((await list()).canSign, true);
});

test('Unsigned peer policy: refuse first contact, legacy pin, expansion, replacement and downgrade before sending keys', async (t) => {
	const owner = '@me:rc1';
	const peer = '@legacy:hs1';
	const relay = directory({ failFirstSend: false });
	let legacy = true;
	let fingerprint;
	let shares = 0;
	const { page } = await openClient(t, () => assert.fail('unexpected REST request'));
	await page.exposeFunction('relay', (uid, id, op, body) => {
		const result = relay.request(uid, id, op, body);
		if (op === 'send') shares++;
		if (legacy && op === 'query' && uid !== peer && result.master_keys[peer]) {
			const [signer] = Object.keys(result.self_signing_keys[peer].keys);
			const first = result.device_keys[peer].FIRST?.keys;
			if (first) fingerprint = `${first['curve25519:FIRST']}:${first['ed25519:FIRST']}`;
			delete result.master_keys[peer];
			delete result.self_signing_keys[peer];
			for (const device of Object.values(result.device_keys[peer])) delete device.signatures[peer][signer];
		}
		return result;
	});
	await page.goto('https://matrix.test/');
	await page.evaluate(
		async ([owner, peer]) => {
			const { MatrixDevice } = await import('/client.js');
			const join = async (uid, id) => {
				const device = await MatrixDevice.open(uid, id, (op, body) => window.relay(uid, id, op, body));
				await device.publish();
				return device;
			};
			window.a = await join(owner, 'LOCAL');
			window.b = await join(peer, 'FIRST');
			window.c = await join(peer, 'SECOND');
			window.inspect = () => window.a.inspectRoom([owner, peer]);
			window.send = () => window.a.encrypt('!dm:hs1', [owner, peer], 'private-text-legacy');
		},
		[owner, peer],
	);
	const inspect = () => page.evaluate(() => window.inspect());
	const send = () => page.evaluate(() => window.send());
	await assert.rejects(send(), /not signed/);
	assert.equal(shares, 0);
	assert.deepEqual(
		(await inspect()).devices.find((d) => d.userId === peer),
		{
			userId: peer,
			deviceId: 'FIRST',
			verified: false,
			unsigned: true,
		},
	);
	const pin = `rc-matrix:${JSON.stringify([owner, 'LOCAL'])}:trust:${peer}`;
	assert.equal(await page.evaluate((pin) => localStorage.getItem(pin), pin), null);
	assert.ok(fingerprint);
	await page.evaluate(({ pin, fingerprint }) => localStorage.setItem(pin, JSON.stringify({ devices: { FIRST: fingerprint } })), {
		pin,
		fingerprint,
	});
	await assert.rejects(send(), /not signed/);
	assert.equal(shares, 0);
	await page.evaluate(async () => {
		const { devices } = await window.b.devices();
		await window.b.approve('SECOND', devices.find(({ deviceId }) => deviceId === 'SECOND').fingerprint);
	});
	await assert.rejects(send(), /not signed/);
	assert.equal(shares, 0);
	await page.evaluate(() => window.c.revoke('FIRST'));
	await assert.rejects(send(), /device identity changed/);
	assert.equal(shares, 0);
	legacy = false;
	await page.evaluate(
		async ([other, peer]) => {
			const { MatrixDevice } = await import('/client.js');
			const device = await MatrixDevice.open(other, 'LOCAL', (op, body) => window.relay(other, 'LOCAL', op, body));
			window.send = () => device.encrypt('!other:hs1', [other, peer], 'private-text-signed');
		},
		['@another:rc1', peer],
	);
	await send();
	legacy = true;
	await assert.rejects(send(), /signing identity changed/);
	assert.equal(shares, 1);
});

test('Recovery: a follower cannot resume, confirm or cancel a replacement after its displayed key was cancelled', async (t) => {
	const userId = '@rotation:rc1';
	const relay = directory();
	const actions = [];
	let backupChecks = 0;
	const { page: owner, routeRequest } = await openClient(t, (_, { op, deviceId, body }) => {
		if (op === 'backupStatus') backupChecks++;
		if (op === 'beginRotation') actions.push([op, body.backup.version]);
		if (op === 'commitRotation' || op === 'cancelRotation') actions.push([op, body.version]);
		return {
			success: true,
			result: op === 'info' ? { userId, status: relay.status(userId, deviceId) } : relay.request(userId, deviceId, op, body),
		};
	});
	const start = async (page) => {
		await page.goto('https://matrix.test/');
		await page.evaluate(async () => {
			window.client = await import('/client.js');
			localStorage.setItem('Meteor.userId', 'rotation');
			localStorage.setItem('Meteor.loginToken', 'rotation-test');
			window.client.startMatrix();
			await window.client.listMatrixDevices();
		});
	};
	await start(owner);
	await owner.evaluate(async () => {
		window.current = await window.client.setupMatrixRecovery();
	});
	const follower = await owner.context().newPage();
	await follower.route('**/*', routeRequest);
	await start(follower);
	const original = await owner.evaluate(async () => (await window.client.listMatrixDevices()).backupVersion);
	const first = await follower.evaluate(async () => {
		window.displayed = await window.client.rotateMatrixRecovery();
		return window.displayed.version;
	});
	await owner.evaluate(async () => {
		const { backupState } = await window.client.listMatrixDevices();
		await window.client.cancelMatrixRotation(backupState.rotationVersion);
		await window.client.backupMatrixKeys();
		await window.client.confirmMatrixRecovery(await window.client.checkMatrixRecovery(window.current));
	});
	const staleResume = () =>
		follower.evaluate(async () => {
			await window.client.rotateMatrixRecovery(window.displayed.version);
		});
	await assert.rejects(staleResume(), /Matrix rotation changed/);
	assert.deepEqual(actions, [
		['beginRotation', first],
		['cancelRotation', first],
	]);
	assert.equal((await owner.evaluate(() => window.client.listMatrixDevices())).backupState.rotation, undefined);
	const next = await owner.evaluate(async () => (await window.client.rotateMatrixRecovery()).version);
	const checksBeforeStaleActions = backupChecks;
	await assert.rejects(staleResume(), /Matrix rotation changed/);
	await assert.rejects(
		follower.evaluate(() => window.client.commitMatrixRotation(window.displayed.version)),
		/Matrix rotation changed/,
	);
	await assert.rejects(
		follower.evaluate(() => window.client.cancelMatrixRotation(window.displayed.version)),
		/Matrix rotation changed/,
	);
	assert.notEqual(first, next);
	const prepared = [
		['beginRotation', first],
		['cancelRotation', first],
		['beginRotation', next],
	];
	assert.deepEqual(actions, prepared);
	const list = await follower.evaluate(() => window.client.listMatrixDevices());
	assert.equal(list.backupVersion, original);
	assert.equal(list.backupState.rotation, 'ready');
	assert.equal(list.backupState.rotationVersion, next);
	assert.equal(list.backupState.pending, false, 'stale actions must not queue work for the new stage');
	assert.equal(backupChecks, checksBeforeStaleActions, 'stale actions must not run a backup on the new stage');
	await start(follower);
	const resumed = await follower.evaluate(async (version) => {
		window.displayed = await window.client.rotateMatrixRecovery(version);
		await window.client.commitMatrixRotation(window.displayed.version);
		return window.displayed.version;
	}, list.backupState.rotationVersion);
	assert.equal(resumed, next);
	assert.deepEqual(actions, [...prepared, ['commitRotation', next]]);
	assert.equal((await owner.evaluate(() => window.client.listMatrixDevices())).backupVersion, next);
	await assert.rejects(owner.evaluate(() => window.client.checkMatrixRecovery(window.current)));
	await follower.evaluate(async () => {
		await window.client.backupMatrixKeys();
		const proof = await window.client.checkMatrixRecovery(window.displayed.recoveryKey);
		await window.client.confirmMatrixRecovery(proof);
	});
});

for (const status of ['active', 'pending']) {
	test(`Local keys: an enrolled ${status} login cannot replace a lost Rust account, even without local markers`, async (t) => {
		const userId = '@loss:rc1';
		const relay = directory({ failFirstSend: false });
		const room = {
			userId,
			roomId: '!private:rc1',
			peers: [userId],
			encryption: { algorithm: 'm.megolm.v1.aes-sha2' },
			deviceRevision: 'a'.repeat(64),
			membership: 'b'.repeat(64),
			audience: 'c'.repeat(64),
		};
		let history;
		let lost;
		const writes = [];
		const { page, routeRequest } = await openClient(t, (path, { rid, op, deviceId, body, message }) => {
			if (lost) {
				if (!['info', 'readInfo', 'devices', 'query'].includes(op)) writes.push(op ?? path);
				assert.equal(deviceId, lost, `unexpected device for ${op ?? path}`);
			}
			if (path === '/v1/chat.sendMessage') {
				assert(message.content.ciphertext);
				history = { ...message, federation: { sender: userId, eventId: '$before', originServerTs: Date.now() } };
				return { success: true };
			}
			assert.equal(path, '/v1/federation.e2ee');
			if (rid && (op === 'info' || op === 'readInfo')) return { success: true, result: room };
			const result = op === 'info' ? { userId, status: relay.status(userId, deviceId) } : relay.request(userId, deviceId, op, body);
			return { success: true, result };
		});
		const start = (tab, token) =>
			tab.evaluate(
				async ({ token, room }) => {
					const client = await import('/client.js');
					if (token) {
						localStorage.setItem('Meteor.userId', 'loss');
						localStorage.setItem('Meteor.loginToken', token);
					}
					window.client = client;
					window.stopMatrix = client.startMatrix();
					const channel = {
						_id: 'private',
						t: 'p',
						federated: true,
						federation: { version: 1, mrid: room.roomId, encryption: room.encryption },
					};
					client.Rooms.state.store(channel);
					window.send = async (id) => client.sendMatrixText(await client.resolveMatrixRoom(channel), id, `private-text-${id}`);
				},
				{ token, room },
			);
		const login = async (token) => {
			await page.goto('https://matrix.test/');
			await start(page, token);
			return page.evaluate(async () => (await window.client.listMatrixDevices()).currentDeviceId);
		};
		const logout = async (deviceId) => {
			await page.evaluate(() => {
				window.stopMatrix();
				window.client.clearLocalSession();
			});
			relay.signOut(userId, deviceId);
		};
		const primary = await login('original');
		await page.evaluate(() => window.send('before'));
		const recovery = await page.evaluate(async () => {
			const key = await window.client.setupMatrixRecovery();
			await window.client.backupMatrixKeys();
			return key;
		});
		if (status === 'pending') await logout(primary);
		const deviceId = status === 'pending' ? await login('unapproved') : primary;
		assert.equal(relay.status(userId, deviceId), status);
		const store = `rc-matrix:${JSON.stringify([userId, deviceId])}`;
		const database = `${store}::matrix-sdk-crypto`;
		const exists = () => page.evaluate(async (name) => (await indexedDB.databases()).some((db) => db.name === name), database);
		await page.reload();
		assert(await exists());
		await page.evaluate(async (name) => {
			await new Promise((resolve, reject) => {
				const deletion = indexedDB.deleteDatabase(name);
				deletion.onsuccess = resolve;
				deletion.onerror = () => reject(deletion.error);
				deletion.onblocked = () => reject(new Error('Rust store still open'));
			});
			for (const key of Object.keys(localStorage)) {
				if (key.startsWith('rc-matrix:')) localStorage.removeItem(key);
			}
		}, database);
		lost = deviceId;
		await start(page);
		const missing = 'Matrix device keys missing or changed';
		const label = 'Federation_Matrix_Local_keys_missing';
		const send = await page.evaluate(() => window.send('blocked').catch((error) => [error.message, window.client.matrixSendLabel(error)]));
		assert.deepEqual({ send, writes, recreated: await exists() }, { send: [missing, label], writes: [], recreated: false });
		assert.equal(await page.evaluate(() => window.client.listMatrixDevices().catch((error) => error.message)), missing);
		assert.equal(await page.evaluate((store) => localStorage.getItem(`${store}:used`), store), '1');
		const follower = await page.context().newPage();
		await follower.route('**/*', routeRequest);
		await follower.goto('https://matrix.test/');
		await start(follower);
		assert.equal(await follower.evaluate(() => window.client.readMatrixDeviceStatus().catch((error) => error.message)), missing);
		assert.deepEqual(
			await follower.evaluate(async (history) => {
				const message = await window.client.onClientMessageReceived(history);
				return [message.e2e, window.client.matrixReadLabel(message.matrixError)];
			}, history),
			['pending', label],
		);
		await follower.close();
		assert.deepEqual(writes, []);
		assert.equal(await exists(), false);
		assert.equal(relay.status(userId, deviceId), status);

		await logout(deviceId);
		lost = undefined;
		const fresh = await login('fresh');
		assert.notEqual(fresh, deviceId);
		assert.equal(relay.status(userId, fresh), 'pending');
		await page.evaluate((key) => window.client.recoverMatrixDevice(key), recovery);
		assert.equal(relay.status(userId, fresh), 'active');
		assert.equal(
			await page.evaluate(async (history) => (await window.client.onClientMessageReceived(history)).msg, history),
			'private-text-before',
		);
	});
}

test('Local keys: validate both public keys and keep the original store through a failed check', async (t) => {
	const userId = '@continuity:rc1';
	const relay = directory();
	let fault;
	const writes = [];
	const { page } = await openClient(t, (_, { op, deviceId, body }) => {
		if (op === 'info') return { success: true, result: { userId, status: relay.status(userId, deviceId) } };
		if (fault && op !== 'devices') writes.push(op);
		const result = relay.request(userId, deviceId, op, body);
		if (fault && op === 'devices') result.keys.device_keys[userId][deviceId].keys[`${fault}:${deviceId}`] = 'different';
		return { success: true, result };
	});
	const start = async () => {
		await page.goto('https://matrix.test/');
		return page.evaluate(async () => {
			window.client = await import('/client.js');
			localStorage.setItem('Meteor.userId', 'continuity');
			localStorage.setItem('Meteor.loginToken', 'original');
			window.stopMatrix = window.client.startMatrix();
			return (await window.client.listMatrixDevices()).devices[0].fingerprint;
		});
	};
	const original = await start();
	for (fault of ['curve25519', 'ed25519']) await assert.rejects(start(), /Matrix device keys missing or changed/);
	assert.deepEqual(writes, []);
	fault = undefined;
	await page.route('**/federation.e2ee', (route) => (route.request().postDataJSON().op === 'devices' ? route.abort() : route.fallback()));
	await assert.rejects(start(), /Failed to fetch/);
	await page.unroute('**/federation.e2ee');
	assert.equal(await start(), original);
});

test('Local keys: a missing account row blocks both the current login and soft logout resume', async (t) => {
	const userId = '@incomplete:rc1';
	const relay = directory();
	const attempts = [];
	let removed = false;
	const { page } = await openClient(t, (path, { op, deviceId, body }) => {
		if (removed && op !== 'info') attempts.push(op ?? path);
		if (path === '/v1/federation.e2ee.resume') return { success: true, result: { resumed: false } };
		return {
			success: true,
			result: op === 'info' ? { userId, status: relay.status(userId, deviceId) } : relay.request(userId, deviceId, op, body),
		};
	});
	await page.goto('https://matrix.test/');
	const start = (token) =>
		page.evaluate(async (token) => {
			window.client = await import('/client.js');
			localStorage.setItem('Meteor.userId', 'incomplete');
			localStorage.setItem('Meteor.loginToken', token);
			window.stopMatrix = window.client.startMatrix();
			return (await window.client.listMatrixDevices()).currentDeviceId;
		}, token);
	const deviceId = await start('first');
	await page.reload();
	const account = (remove) =>
		page.evaluate(
			({ name, remove }) =>
				new Promise((resolve, reject) => {
					const open = indexedDB.open(name);
					open.onerror = () => reject(open.error);
					open.onsuccess = () => {
						const db = open.result;
						const tx = db.transaction('core', remove ? 'readwrite' : 'readonly');
						const core = tx.objectStore('core');
						if (remove) core.delete('account');
						const row = core.getKey('account');
						const identity = core.getKey('private_identity');
						tx.oncomplete = () => resolve([row.result, identity.result]);
						tx.onabort = () => reject(tx.error);
						db.close();
					};
				}),
			{ name: `rc-matrix:${JSON.stringify([userId, deviceId])}::matrix-sdk-crypto`, remove },
		);
	assert.deepEqual(await account(true), [undefined, 'private_identity']);
	removed = true;
	await assert.rejects(start('first'), /Matrix device keys missing or changed/);
	await page.evaluate(() => {
		window.stopMatrix();
		window.client.parkMatrixLogin();
		localStorage.removeItem('Meteor.loginToken');
	});
	await assert.rejects(start('renewed'), /Matrix device keys missing or changed/);
	assert.deepEqual(attempts, []);
	assert.deepEqual(await account(false), [undefined, 'private_identity']);
});

test('Login lifetime: the original Olm device signs for the new login and survives a lost reply and reload', async (t) => {
	const userId = '@lifetime:rc1';
	const relay = directory();
	const hash = (value, encoding) => createHash('sha256').update(value).digest(encoding);
	const loginId = `RC${hash(`matrix-device:${hash('renewed', 'base64')}`, 'hex').slice(0, 32)}`;
	let original;
	let publicKey;
	let claims = 0;
	const { page } = await openClient(t, (path, { op, deviceId, body, signature }) => {
		original ??= deviceId;
		assert.equal(deviceId, original);
		if (path === '/v1/federation.e2ee.resume') {
			const statement = JSON.stringify(['rc-matrix-resume-v1', 'lifetime', userId, original, loginId]);
			assert.match(signature, /^[A-Za-z0-9+/]{86}$/);
			assert(verify(null, Buffer.from(statement), publicKey, Buffer.from(signature, 'base64')));
			claims++;
			return { success: true, result: { resumed: true } };
		}
		if (op === 'upload' && body.device_keys) {
			const x = body.device_keys.keys[`ed25519:${deviceId}`];
			publicKey = createPublicKey({ format: 'jwk', key: { kty: 'OKP', crv: 'Ed25519', x } });
		}
		return {
			success: true,
			result: op === 'info' ? { userId, status: relay.status(userId, deviceId) } : relay.request(userId, deviceId, op, body),
		};
	});
	await page.goto('https://matrix.test/');
	const start = (token) =>
		page.evaluate(async (token) => {
			window.client = await import('/client.js');
			localStorage.setItem('Meteor.userId', 'lifetime');
			localStorage.setItem('Meteor.loginToken', token);
			window.stopMatrix = window.client.startMatrix();
			return (await window.client.listMatrixDevices()).devices[0].fingerprint;
		}, token);
	const fingerprint = await start('first');
	await page.evaluate(() => {
		window.stopMatrix();
		window.client.parkMatrixLogin();
		localStorage.removeItem('Meteor.loginToken');
	});
	await page.route('**/federation.e2ee.resume', (route) => route.abort(), { times: 1 });
	await assert.rejects(start('renewed'));
	await page.reload();
	assert.equal(await start('renewed'), fingerprint);
	assert.equal(claims, 1);
	await page.reload();
	assert.equal(await start('renewed'), fingerprint);
	assert.equal(claims, 1);
});

test('Login lifetime: interrupted rotation survives reconnect, interrupted logout cleans only its own Rust store and journal', async (t) => {
	const userId = '@lifetime:rc1';
	const relay = directory();
	const { page } = await openClient(t, (_, { op, deviceId, body }) => ({
		success: true,
		result: op === 'info' ? { userId, status: relay.status(userId, deviceId) } : relay.request(userId, deviceId, op, body),
	}));
	await page.goto('https://matrix.test/');
	const start = () =>
		page.evaluate(async () => {
			window.client = await import('/client.js');
			localStorage.setItem('Meteor.userId', 'lifetime');
			localStorage.setItem('Meteor.loginToken', 'login-lifetime');
			window.stopMatrix = window.client.startMatrix();
			const list = await window.client.listMatrixDevices();
			return list.devices[0].fingerprint;
		});
	const fingerprint = await start();
	await page.evaluate(() => window.client.setupMatrixRecovery().then(() => undefined));
	let offline = true;
	await page.route('**/federation.e2ee', (route) =>
		offline && route.request().postDataJSON().op === 'beginRotation' ? route.abort() : route.fallback(),
	);
	await assert.rejects(page.evaluate(() => window.client.rotateMatrixRecovery()));
	const store = await page.evaluate(() => `rc-matrix:${localStorage.getItem('rc-matrix:last-device')}`);
	const phase = () => page.evaluate(async (store) => (await window.client.recoveryJournal(store))?.phase, store);
	assert.equal(await phase(), 'preparing');
	offline = false;
	await page.reload();
	assert.equal(await start(), fingerprint);
	await page.evaluate(async () => {
		const { backupState } = await window.client.listMatrixDevices();
		await window.client.rotateMatrixRecovery(backupState.rotationVersion);
	});
	assert.equal(await phase(), 'ready');
	const retiredNativeKey = await page.evaluate(async (store) => {
		const { clearLocalSession, recoveryJournal } = window.client;
		const [, id] = JSON.parse(localStorage.getItem('rc-matrix:last-device'));
		await recoveryJournal('other-device', await recoveryJournal(store));
		localStorage.setItem('private_key', 'native-key');
		window.stopMatrix();
		// Interrupt cleanup while waiting for the previous owner to drain.
		const locked = Promise.withResolvers();
		void navigator.locks.request(`rc-matrix:owner:${id}`, async () => {
			locked.resolve();
			await new Promise(() => {});
		});
		await locked.promise;
		clearLocalSession();
		const retired = localStorage.getItem('private_key');
		localStorage.setItem('private_key', 'replacement-native-key');
		return retired;
	}, store);
	assert.equal(retiredNativeKey, null);
	await page.reload();
	await page.evaluate(async () => {
		window.client = await import('/client.js');
	});
	await page.waitForFunction(
		async (store) =>
			!(await window.client.recoveryJournal(store)) && !(await indexedDB.databases()).some(({ name }) => name.startsWith(`${store}::`)),
		store,
		{ timeout: 5000 },
	);
	assert.equal(await phase(), undefined);
	assert.equal(await page.evaluate(async () => (await window.client.recoveryJournal('other-device')).phase), 'ready');
	assert.equal(await page.evaluate(() => localStorage.getItem('private_key')), 'replacement-native-key');
});

test('Login lifetime: a restored session survives unrelated storage events before same-token renewal', async (t) => {
	const userId = '@renew:rc1';
	const relay = directory();
	const { page } = await openClient(t, (_, { op, deviceId, body }) => ({
		success: true,
		result: op === 'info' ? { userId, status: relay.status(userId, deviceId) } : relay.request(userId, deviceId, op, body),
	}));
	await page.goto('https://matrix.test/');
	const result = await page.evaluate(async () => {
		const client = await import('/client.js');
		localStorage.setItem('Meteor.userId', 'renew');
		localStorage.setItem('Meteor.loginToken', 'original');
		const stop = client.startMatrix();
		const before = await client.listMatrixDevices();
		window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
		localStorage.setItem('Meteor.loginTokenExpires', new Date(0).toISOString());
		window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
		window.dispatchEvent(new StorageEvent('storage', { key: 'unrelated' }));
		const denied = await client.readMatrixDeviceStatus().then(
			() => false,
			() => true,
		);
		localStorage.setItem('Meteor.loginTokenExpires', new Date(Date.now() + 60_000).toISOString());
		window.dispatchEvent(new StorageEvent('storage', { key: 'Meteor.loginTokenExpires' }));
		const after = await client.readMatrixDeviceStatus();
		stop();
		return { denied, same: before.devices[0].fingerprint === after.devices[0].fingerprint };
	});
	assert.deepEqual(result, { denied: true, same: true });
});

test('Login lifetime: offline expiry blocks use without destroying the device or recovery journal', async (t) => {
	const userId = '@renew:rc1';
	const relay = directory();
	const { page } = await openClient(t, (_, { op, deviceId, body }) => ({
		success: true,
		result: op === 'info' ? { userId, status: relay.status(userId, deviceId) } : relay.request(userId, deviceId, op, body),
	}));
	await page.goto('https://matrix.test/');
	const result = await page.evaluate(async () => {
		const client = await import('/client.js');
		localStorage.setItem('Meteor.userId', 'renew');
		localStorage.setItem('Meteor.loginToken', 'original');
		const stop = client.startMatrix();
		const before = await client.listMatrixDevices();
		await client.setupMatrixRecovery();
		await client.rotateMatrixRecovery();
		const store = `rc-matrix:${localStorage.getItem('rc-matrix:last-device')}`;
		localStorage.setItem('Meteor.loginTokenExpires', new Date(0).toISOString());
		const denied = await client.readMatrixDeviceStatus().then(
			() => false,
			() => true,
		);
		stop();
		localStorage.setItem('Meteor.loginTokenExpires', new Date(Date.now() + 60_000).toISOString());
		const release = client.startMatrix();
		const after = await client.readMatrixDeviceStatus();
		const phase = (await client.recoveryJournal(store))?.phase;
		release();
		return { denied, phase, same: before.devices[0].fingerprint === after.devices[0].fingerprint };
	});
	assert.deepEqual(result, { denied: true, phase: 'ready', same: true });
});

test('Login lifetime: a replacement login cannot inherit rendered Matrix text or media keys', async (t) => {
	const { page } = await openClient(t, () => assert.fail('unexpected REST request'));
	await page.goto('https://matrix.test/');
	const result = await page.evaluate(async () => {
		const { Messages, startMatrix, inspectMatrixRoom } = await import('/client.js');
		localStorage.setItem('Meteor.loginToken', 'original');
		const stop = startMatrix();
		// Rendered Matrix text only exists once the engine is running.
		await inspectMatrixRoom({ t: 'c' }).catch(() => undefined);
		const content = { algorithm: 'm.megolm.v1.aes-sha2', ciphertext: 'encrypted' };
		Messages.state.store({
			_id: 'matrix',
			t: 'e2e',
			e2e: 'done',
			content,
			msg: 'previous',
			md: ['private'],
			matrixMedia: { key: 'secret' },
		});
		Messages.state.store({ _id: 'native', t: 'e2e', e2e: 'done', msg: 'native' });
		localStorage.setItem('Meteor.loginToken', 'replacement');
		window.dispatchEvent(new StorageEvent('storage', { key: 'Meteor.loginToken' }));
		stop();
		const { msg, md, matrixMedia, e2e, content: encrypted } = Messages.state.get('matrix');
		return [msg, md, matrixMedia, e2e, encrypted.ciphertext, Messages.state.get('native').msg];
	});
	assert.deepEqual(result, ['', undefined, undefined, 'pending', 'encrypted', 'native']);
});

test('Login lifetime: changing session storage preserves Matrix pins, migrates native keys and clears old drafts', async (t) => {
	const { page } = await openClient(t, () => assert.fail('unexpected REST request'));
	await page.goto('https://matrix.test/');
	const result = await page.evaluate(async () => {
		const { setStorageBackend } = await import('/client.js');
		localStorage.setItem('Meteor.loginToken', 'lifetime');
		localStorage.setItem('private_key', 'native-key');
		localStorage.setItem('rc-matrix:["@reader:rc","TEST"]:trust:@peer:rc', 'pinned');
		localStorage.setItem('composer_uploads_reader_room', 'private draft');
		setStorageBackend('session');
		return [
			sessionStorage.getItem('private_key'),
			localStorage.getItem('Meteor.loginToken'),
			localStorage.getItem('rc-matrix:["@reader:rc","TEST"]:trust:@peer:rc'),
			localStorage.getItem('composer_uploads_reader_room'),
		];
	});
	assert.deepEqual(result, ['native-key', null, 'pinned', null]);
});

test('Device stream: 100 joined rooms, paged catch-up, idle, reconnect and explicit logout', async (t) => {
	const userId = '@stream:rc1';
	const relay = directory();
	const sync = [];
	const { page } = await openClient(t, (_, { rid, op, deviceId, body }) => {
		const success = (result) => ({ success: true, result });
		if (op === 'info') return success({ userId, status: relay.status(userId, deviceId) });
		if (op === 'readInfo')
			return success({
				userId,
				roomId: `!${rid}:rc1`,
				peers: [userId],
				encryption: { algorithm: 'm.megolm.v1.aes-sha2' },
				deviceRevision: 'a'.repeat(64),
				membership: 'b'.repeat(64),
				audience: 'c'.repeat(64),
			});
		if (op === 'sync') {
			sync.push([rid, body.since]);
			const page = relay.request(userId, deviceId, op, {});
			return success({ ...page, next_batch: `cursor-${sync.length}`, limited: sync.length === 1, tracked_users: [userId] });
		}
		return success(relay.request(userId, deviceId, op, body));
	});
	await page.goto('https://matrix.test/');
	await page.evaluate(async () => {
		const client = await import('/client.js');
		localStorage.setItem('Meteor.userId', 'stream');
		localStorage.setItem('Meteor.loginToken', 'stream-login');
		for (let i = 0; i < 100; i++) {
			const rid = `room${i}`;
			client.Rooms.state.store({
				_id: rid,
				t: 'p',
				federated: true,
				federation: {
					version: 1,
					mrid: `!${rid}:rc1`,
					origin: 'rc1',
					encryption: { algorithm: 'm.megolm.v1.aes-sha2' },
				},
			});
			client.Subscriptions.state.store({ _id: `sub${i}`, rid });
		}
		window.stopMatrix = client.startMatrix(true);
	});
	const cursor = (token) =>
		page.waitForFunction(
			(token) => Object.keys(localStorage).some((key) => key.endsWith(':sync') && localStorage.getItem(key) === token),
			token,
			{ timeout: 5000 },
		);
	await cursor('cursor-2');
	assert.deepEqual(sync, [
		[undefined, undefined],
		[undefined, 'cursor-1'],
	]);
	await page.clock.install();
	await page.clock.fastForward(15000);
	await page.evaluate(() => {
		for (let i = 0; i < 20; i++) window.dispatchEvent(new Event('online'));
	});
	await page.clock.runFor(500);
	await cursor('cursor-3');
	assert.deepEqual(sync.slice(2), [[undefined, 'cursor-2']]);
	const names = () =>
		page.evaluate(async () => (await indexedDB.databases()).map(({ name }) => name).filter((name) => name.startsWith('rc-matrix:[')));
	assert((await names()).length > 0);
	await page.evaluate(() => {
		localStorage.removeItem('Meteor.loginToken');
		window.dispatchEvent(new StorageEvent('storage', { key: 'Meteor.loginToken' }));
		window.stopMatrix();
	});
	// Login cleanup removes the cursor only once both database deletions have completed.
	await page.waitForFunction(() => !Object.keys(localStorage).some((key) => key.startsWith('rc-matrix:[')), null, { timeout: 3000 });
	assert.deepEqual(await names(), []);
	assert.equal(await page.evaluate(() => Object.keys(localStorage).some((key) => key.startsWith('rc-matrix:['))), false);
});

test('Logout protection starts on real background room-key delivery, not enrollment, and checks stay read-only', async (t) => {
	const relay = directory({ failFirstSend: false });
	const owner = '@me:rc1';
	const peer = '@other:hs1';
	const requests = [];
	const { page } = await openClient(t, (path, { rid, op, deviceId, body }) => {
		assert.equal(path, '/v1/federation.e2ee');
		assert.equal(rid, undefined);
		requests.push({ op, body });
		const result = op === 'info' ? { userId: owner, status: relay.status(owner, deviceId) } : relay.request(owner, deviceId, op, body);
		return { success: true, result };
	});
	await page.exposeFunction('relay', (id, op, body) => relay.request(peer, id, op, body));
	await page.goto('https://matrix.test/');
	const marker = await page.evaluate(async () => {
		localStorage.setItem('Meteor.userId', 'owner');
		localStorage.setItem('Meteor.loginToken', 'disposable-browser-session');
		window.client = await import('/client.js');
		window.stopMatrix = window.client.startMatrix(true);
		await window.client.listMatrixDevices();
		return `rc-matrix:${localStorage.getItem('rc-matrix:last-device')}:used`;
	});
	assert.equal(await page.evaluate((key) => localStorage.getItem(key), marker), null);
	await page.evaluate(
		async ([peer, owner]) => {
			const other = await window.client.MatrixDevice.open(peer, 'OTHER', (op, body) => window.relay('OTHER', op, body));
			await other.sync();
			await other.encrypt('!keys:hs1', [peer, owner], 'historical text');
			await other.close();
		},
		[peer, owner],
	);
	relay.release();
	await page.evaluate(() => window.client.wakeMatrix());
	await page.waitForFunction((key) => localStorage.getItem(key) === '1', marker, { timeout: 5000 });
	await page.evaluate(async () => {
		window.saved = await window.client.setupMatrixRecovery();
		await window.client.backupMatrixKeys();
	});
	requests.length = 0;
	await assert.rejects(page.evaluate(() => window.client.checkMatrixRecovery('wrong input')));
	const count = await page.evaluate(async () => {
		const proof = await window.client.checkMatrixRecovery(window.saved);
		await window.client.confirmMatrixRecovery(proof);
		return proof.total;
	});
	assert.equal(count, 1);
	for (const { op, body } of requests) {
		if (op === 'getDehydratedDevice') {
			assert.deepEqual(body, {});
			continue;
		}
		assert(['info', 'devices', 'getRecovery', 'backupStatus', 'restoreKeys'].includes(op), `unexpected check operation: ${op}`);
		assert(Object.keys(body).every((key) => ['version', 'after'].includes(key)));
	}
	await page.evaluate(() => window.stopMatrix());
});

test('Matrix room inspection: scoped joined devices, no implicit trust, missing directory and no enrollment', async (t) => {
	const relay = directory();
	const userId = '@admin:rc1';
	const alice = '@alice:hs1';
	const bob = '@bob:hs1';
	const rooms = { dm: [userId, alice], channel: [userId, bob] };
	const encryption = { algorithm: 'm.megolm.v1.aes-sha2' };
	const revision = 'a'.repeat(64);
	let enrolling = false;
	let missing;
	const { page } = await openClient(t, (path, { rid, op, deviceId, body }) => {
		assert.equal(path, '/v1/federation.e2ee');
		if (enrolling || !rid) {
			assert.equal(rid, undefined);
			if (!enrolling) assert(['info', 'devices'].includes(op), `unexpected account operation: ${op}`);
			const status = relay.status(userId, deviceId);
			if (op === 'devices' && status === 'unknown') return { success: true, result: { userId, currentDeviceId: deviceId, devices: [] } };
			const result = op === 'info' ? { userId, status } : relay.request(userId, deviceId, op, body);
			return { success: true, result };
		}
		const peers = rooms[rid];
		assert(peers, `unexpected account operation: ${op}`);
		if (op === 'readInfo') {
			return {
				success: true,
				result: {
					userId,
					roomId: `!${rid}:hs1`,
					peers,
					encryption,
					deviceRevision: revision,
					audience: revision,
					...(rid === 'channel' && { membership: revision }),
				},
			};
		}
		assert.equal(op, 'query');
		for (const target of Object.keys(body.device_keys)) assert(peers.includes(target), `out-of-room query for ${target}`);
		const result = relay.request(userId, deviceId, op, body);
		if (missing) delete result.device_keys[missing];
		return { success: true, result };
	});
	await page.exposeFunction('relay', relay.request);
	await page.goto('https://matrix.test/');
	await page.evaluate(
		async ({ alice, bob, encryption }) => {
			const client = await import('/client.js');
			localStorage.setItem('Meteor.userId', 'admin');
			localStorage.setItem('Meteor.loginToken', 'disposable-browser-session');
			window.client = client;
			window.stopMatrix = client.startMatrix();
			window.inspectRoom = (rid) =>
				client.inspectMatrixRoom({
					_id: rid,
					t: rid === 'dm' ? 'd' : 'p',
					federated: true,
					federation: { mrid: `!${rid}:hs1`, encryption },
				});
			const join = async (user, id) => {
				const peer = await client.MatrixDevice.open(user, id, (op, body) => window.relay(user, id, op, body));
				await peer.publish();
				return peer;
			};
			window.alice = await join(alice, 'ALICE');
			await join(bob, 'BOB');
			await join(alice, 'SECOND');
		},
		{ alice, bob, encryption },
	);
	const inspect = (rid) => page.evaluate((rid) => window.inspectRoom(rid), rid);
	const status = () => page.evaluate(() => window.client.readMatrixDeviceStatus());
	await assert.rejects(status(), /Matrix device fingerprint mismatch/);
	await assert.rejects(inspect('dm'), /Missing advertised Matrix peer device/);
	enrolling = true;
	const { currentDeviceId } = await page.evaluate(() => window.client.listMatrixDevices());
	enrolling = false;
	assert.equal((await status()).currentDeviceId, currentDeviceId);
	const current = { userId, deviceId: currentDeviceId, verified: true };
	const peer = { userId: alice, deviceId: 'ALICE', verified: false };
	const second = { userId: bob, deviceId: 'BOB', verified: false };
	const [dm, channel] = await Promise.all([inspect('dm'), inspect('channel')]);
	assert.deepEqual(dm, { userId, devices: [current, peer], changed: [] });
	assert.deepEqual(channel, { userId, devices: [current, second], changed: [] });
	rooms.channel.push(alice);
	assert.deepEqual((await inspect('channel')).devices, [current, second, peer]);
	assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes(':trust:'))), []);
	missing = bob;
	await assert.rejects(inspect('channel'), /Missing advertised Matrix peer device/);
	missing = undefined;
	rooms.channel.pop();
	assert.deepEqual((await inspect('channel')).devices, [current, second]);
	await page.evaluate(async () => {
		const { devices } = await window.alice.devices();
		await window.alice.approve('SECOND', devices.find(({ deviceId }) => deviceId === 'SECOND').fingerprint);
	});
	assert.deepEqual(new Set((await inspect('dm')).devices), new Set([current, peer, { ...peer, deviceId: 'SECOND' }]));
	await page.evaluate(() => window.alice.revoke('SECOND'));
	assert.deepEqual((await inspect('dm')).devices, [current, peer]);
	relay.replaceIdentity();
	await assert.rejects(inspect('dm'), /Unaccepted Matrix device keys/);
	await page.evaluate(() => window.stopMatrix());
	await assert.rejects(inspect('dm'), /Inactive Matrix device/);
});

test('Matrix client: DM and channel revisions, delayed keys, membership, echo, reload, approval and revocation', async (t) => {
	const relay = directory({ failFirstSend: false });
	const peers = ['@admin:rc1', '@alice:hs1'];
	const roomId = '!dm:hs1';
	const encryption = { algorithm: 'm.megolm.v1.aes-sha2' };
	let published = false;
	let registeredDevice;
	const outgoing = new Map();
	const uploads = [];
	const mediaId = '7'.repeat(32);
	const bob = '@bob:hs1';
	const notices = [];
	const channel = {
		roomId: '!private:hs1',
		peers: [peers[0], bob],
		membership: 'a'.repeat(64),
		deviceRevision: 'd'.repeat(64),
		audience: '1'.repeat(64),
	};
	const dm = { roomId, peers, deviceRevision: 'e'.repeat(64), audience: '2'.repeat(64) };
	const accountOps = [
		'sync',
		'devices',
		'revoke',
		'signing',
		'signatures',
		'upload',
		'recover',
		'setupRecovery',
		'getRecovery',
		'backupKeys',
		'restoreKeys',
		'controlSend',
		'controlSync',
		'controlAck',
		'trustQuery',
		'trustSign',
		'restoreSession',
		'backupStatus',
		'beginRotation',
		'stageKeys',
		'readStage',
		'commitRotation',
		'cancelRotation',
		'getDehydratedDevice',
		'putDehydratedDevice',
		'dehydratedEvents',
	];
	const roomless = new Set();
	const post = (path, params) => {
		assert(!JSON.stringify(params).includes('private-text-'), 'plaintext reached REST');
		if (path === '/v1/chat.sendMessage') {
			if (params.message.rid === 'channel') {
				assert.deepEqual(Object.keys(params).sort(), ['matrixAudience', 'matrixDeviceRevision', 'matrixMembership', 'message']);
				assert.equal(params.matrixAudience, channel.audience);
				assert.equal(params.matrixDeviceRevision, channel.deviceRevision);
				assert.equal(params.matrixMembership, channel.membership);
			} else {
				assert.equal(params.message.rid, 'dm');
				assert.deepEqual(Object.keys(params).sort(), ['matrixAudience', 'matrixDeviceRevision', 'message']);
				assert.equal(params.matrixAudience, dm.audience);
				assert.equal(params.matrixDeviceRevision, dm.deviceRevision);
			}
			assert.deepEqual(Object.keys(params.message).sort(), ['_id', 'content', 'e2e', 'rid', 't']);
			assert.equal(params.message.t, 'e2e');
			assert.equal(params.message.e2e, 'pending');
			assert.equal(params.message.content.algorithm, encryption.algorithm);
			outgoing.set(params.message._id, params.message);
			return { success: true };
		}
		assert.equal(path, '/v1/federation.e2ee');
		const { rid, op, deviceId, body } = params;
		assert.match(deviceId, /^RC[0-9a-f]{32}$/);
		if (!rid) {
			assert(!Object.hasOwn(params, 'rid'));
			assert(accountOps.includes(op) || ['info', 'query', 'claim'].includes(op), `unexpected roomless ${op}`);
			roomless.add(op);
			if (op === 'claim') assert.deepEqual(Object.keys(body.one_time_keys), [peers[0]]);
			if (op === 'query') {
				const joined = new Set([...dm.peers, ...channel.peers]);
				for (const user of Object.keys(body.device_keys)) assert(joined.has(user));
			}
			if (op === 'info') return { success: true, result: { userId: peers[0], status: relay.status(peers[0], deviceId) } };
			const result = relay.request(peers[0], deviceId, op, body);
			if (op === 'sync' && notices.length) result.to_device.events.push(...notices.splice(0));
			if (op === 'signatures' && !published) {
				registeredDevice = deviceId;
				published = true;
			}
			return { success: true, result };
		}
		assert(['dm', 'channel'].includes(rid));
		assert(!accountOps.includes(op), `room-scoped ${op}`);
		const info = rid === 'dm' ? dm : channel;
		if (op === 'info' || op === 'readInfo') return { success: true, result: { ...info, userId: peers[0], encryption } };
		if (op === 'send') {
			assert.equal(body.revision, info.deviceRevision, 'room key delivery must carry the same fresh revision as the send');
			assert.equal(body.audience, info.audience, 'room key delivery must be bound to the exact room and membership epoch');
		}
		if (op === 'query' || op === 'claim' || op === 'send') {
			for (const target of Object.keys(body.device_keys ?? body.one_time_keys ?? body.messages)) {
				assert(info.peers.includes(target), `out-of-room ${op} for ${target} in ${rid}`);
			}
		}
		return { success: true, result: relay.request(peers[0], deviceId, op, body) };
	};
	const { browser, page, routeRequest } = await openClient(t, post, undefined, '/workspace');
	await page.exposeFunction('relay', (user, device, op, body) => {
		const result = relay.request(user, device, op, body);
		if (op === 'query' && Object.hasOwn(body.device_keys, peers[0])) {
			assert(published, 'Admin must complete cross-signing before the peer queries its device');
			const recipients = Object.values(result.device_keys[peers[0]]);
			const logins = recipients.filter((device) => !device.dehydrated);
			assert.deepEqual(
				logins.map((device) => device.device_id),
				[registeredDevice],
			);
			if (roomless.has('putDehydratedDevice')) assert(recipients.some((device) => device.dehydrated));
		}
		return result;
	});
	const open = async () => {
		await page.goto('https://matrix.test/');
		await page.evaluate(
			async ({ roomId, encryption }) => {
				const client = await import('/client.js');
				localStorage.setItem('Meteor.userId', 'admin');
				localStorage.setItem('Meteor.loginToken', 'disposable-browser-session');
				window.client = client;
				window.stopMatrix = client.startMatrix(true);
				const list = await client.listMatrixDevices();
				if (list.currentDeviceId !== list.primaryDeviceId || list.devices[0].status !== 'active') throw new Error('Primary not enrolled');
				client.Rooms.state.store({
					_id: 'dm',
					t: 'd',
					federated: true,
					federation: { version: 1, mrid: roomId, origin: 'hs1', encryption },
				});
				client.Subscriptions.state.store({ _id: 'subscription', rid: 'dm' });
				window.joinChannel = (mrid) => {
					client.Rooms.state.store({
						_id: 'channel',
						t: 'p',
						federated: true,
						federation: { version: 1, mrid, origin: 'hs1', encryption },
					});
					client.Subscriptions.state.store({ _id: 'private', rid: 'channel' });
				};
				window.send = async (rid, id) => {
					const context = await client.resolveMatrixRoom(client.Rooms.state.get(rid));
					await client.sendMatrixText(context, id, `private-text-${id}`);
				};
				window.receive = async (message) => {
					const processed = await client.onClientMessageReceived(message);
					client.Messages.state.store(processed);
					return processed.e2e;
				};
			},
			{ roomId, encryption },
		);
	};
	await open();
	assert(published);
	const content = await page.evaluate(
		async ({ peers, roomId }) => {
			window.alice = await window.client.MatrixDevice.open(peers[1], 'ALICE', (op, body) => window.relay(peers[1], 'ALICE', op, body));
			await window.alice.sync();
			return window.alice.encrypt(roomId, peers, 'private-text-in');
		},
		{ peers, roomId },
	);
	const received = {
		_id: 'in',
		rid: 'dm',
		t: 'e2e',
		e2e: 'pending',
		content,
		federation: { sender: peers[1], eventId: '$in', originServerTs: Date.now() },
	};
	const withheld = {
		sender: peers[1],
		type: 'm.room_key.withheld',
		received_at: Date.now(),
		content: {
			...encryption,
			room_id: roomId,
			session_id: content.session_id,
			sender_key: content.sender_key,
			code: 'm.unverified',
			from_device: 'ALICE',
			reason: 'untrusted-private-reason',
		},
	};
	const different = (fields) => ({ ...withheld, content: { ...withheld.content, ...fields } });
	notices.push(
		different({ room_id: channel.roomId }),
		different({ session_id: 'A'.repeat(43) }),
		different({ sender_key: 'B'.repeat(43) }),
		different({ from_device: 'OTHER' }),
		{ ...withheld, sender: bob },
		{ ...withheld, received_at: 1 },
		different({ code: 'm.no_olm', room_id: undefined, session_id: undefined }),
		different({ code: 'm.no_olm' }),
		different({ session_id: undefined }),
		different({ room_id: undefined }),
	);
	assert.equal(await page.evaluate((msg) => window.receive(msg), received), 'pending');
	assert.equal(await page.evaluate(() => window.client.Messages.state.get('in').matrixError), 'delayed');
	const expectStatus = async (code, status) => {
		notices.push(different({ code }));
		await page.evaluate(() => window.client.wakeMatrix());
		await page.waitForFunction((status) => window.client.Messages.state.get('in')?.matrixError === status, status, { timeout: 5000 });
		assert.equal(await page.evaluate(() => window.client.Messages.state.get('in').e2e), 'pending');
	};
	await expectStatus('m.unverified', 'unverified');
	await expectStatus('m.unauthorised', 'denied');
	await expectStatus('m.unavailable', 'unavailable');
	await expectStatus('m.blacklisted', 'blocked');
	assert.equal(await page.evaluate(() => JSON.stringify(localStorage).includes('untrusted-private-reason')), false);
	const follower = await page.context().newPage();
	await follower.route('**/*', routeRequest);
	await follower.goto('https://matrix.test/');
	const view = await follower.evaluate(
		async ({ received, roomId, encryption }) => {
			const client = await import('/client.js');
			const stop = client.startMatrix();
			try {
				client.Rooms.state.store({ _id: 'dm', t: 'd', federated: true, federation: { version: 1, mrid: roomId, encryption } });
				const status = await client.onClientMessageReceived(received);
				return [status.e2e, status.matrixError];
			} finally {
				stop();
			}
		},
		{ received, roomId, encryption },
	);
	assert.deepEqual(view, ['pending', 'blocked']);
	await follower.close();
	relay.release();
	await page.evaluate(() => window.client.wakeMatrix());
	await page.waitForFunction(() => window.client.Messages.state.get('in')?.msg === 'private-text-in', null, { timeout: 10000 });
	assert.equal(await page.evaluate(() => window.client.Messages.state.get('in').matrixError), undefined);
	notices.push(withheld);
	await page.evaluate(() => window.client.wakeMatrix());
	assert.equal(await page.evaluate((msg) => window.receive(msg), received), 'done');
	await page.evaluate(async () => {
		await window.client.setupMatrixRecovery();
	});
	assert(roomless.has('setupRecovery'));
	roomless.delete('backupKeys');
	roomless.delete('sync');
	await page.evaluate(() => window.send('dm', 'out'));
	assert.equal(roomless.has('sync'), false, 'ordinary sends must not rescan all joined rooms');
	const localEcho = (id) => ({ ...outgoing.get(id), federation: { sender: peers[0], eventId: `$${id}`, originServerTs: Date.now() } });
	const echo = localEcho('out');
	assert.equal(await page.evaluate((msg) => window.receive(msg), echo), 'done');
	assert.equal(
		await page.evaluate(
			({ roomId, msg }) =>
				window.alice.decrypt(roomId, {
					type: 'm.room.encrypted',
					content: msg.content,
					event_id: '$out',
					sender: msg.federation.sender,
					origin_server_ts: msg.federation.originServerTs,
				}),
			{ roomId, msg: echo },
		),
		'private-text-out',
	);

	const attempts = [];
	const api = 'https://matrix.test/workspace/api/v1/federation.e2ee.media';
	const url = `mxc://rc1/${mediaId}`;
	const binary = 'application/octet-stream';
	const size = Buffer.byteLength('private-video');
	const setLimit = (value) =>
		page.evaluate((value) => window.client.PublicSettings.state.store({ _id: 'FileUpload_MaxFileSize', value }), value);
	await setLimit(size);
	await page.route(`${api}.upload?*`, (route) => {
		uploads.push(route.request());
		return route.fulfill({ json: { success: true, result: { url } } });
	});
	const submit = '**/api/v1/chat.sendMessage';
	await page.route(submit, (route) => {
		attempts.push(route.request().postDataJSON());
		return attempts.length === 1 ? route.abort() : route.fulfill({ json: { success: true } });
	});
	await page.evaluate(async () => {
		const { client } = window;
		const context = await client.resolveMatrixRoom(client.Rooms.state.get('dm'));
		const composer = {};
		const file = new File(['private-video'], 'private-name.webm', { type: 'video/webm' });
		const send = (id) => client.sendMatrixAttachment(context, id, 'private-caption', composer, { id: 'attachment', file, voice: false });
		const acknowledged = await send('initial-id').then(
			() => true,
			() => false,
		);
		if (acknowledged) throw new Error('Lost acknowledgment reported as success');
		await send('retry-id');
	});
	await page.unroute(submit);
	assert.equal(uploads.length, 1);
	const verifyRequest = (request, type) => {
		assert.equal(request.method(), 'POST');
		const headers = request.headers();
		assert.equal(headers['content-type'], type);
		assert.equal(headers['x-user-id'], 'admin');
		assert.equal(headers['x-auth-token'], 'disposable-browser-session');
		assert.equal(headers['content-disposition'], undefined);
		assert(!JSON.stringify(headers).includes('private-'));
	};
	verifyRequest(uploads[0], binary);
	assert.deepEqual([...new URL(uploads[0].url()).searchParams].sort(), [
		['deviceId', registeredDevice],
		['rid', 'dm'],
	]);
	const ciphertext = uploads[0].postDataBuffer();
	assert.equal(ciphertext.length, size);
	assert.notDeepEqual(ciphertext, Buffer.from('private-video'));
	assert.equal(attempts.length, 2);
	assert.deepEqual(attempts[1], attempts[0]);
	assert.equal(attempts[0].message._id, 'initial-id');
	assert.equal(attempts[0].matrixMediaId, mediaId);
	assert(!JSON.stringify(attempts[0].message).includes(mediaId));
	assert(!JSON.stringify(attempts).includes('private-'));

	const mediaEcho = { ...attempts[0].message, federation: { sender: peers[0], eventId: '$media', originServerTs: Date.now() } };
	const downloads = [];
	const download = () =>
		page.evaluate(async () => {
			const { client } = window;
			const { matrixMedia } = client.Messages.state.get('initial-id');
			const blob = await client.downloadMatrixMedia('dm', matrixMedia);
			return [blob.type, await blob.text()];
		});
	let response = { contentType: binary, body: ciphertext };
	await page.route(`${api}.download`, (route) => {
		downloads.push(route.request());
		return route.fulfill(response);
	});
	await setLimit(size - 1);
	assert.equal(await page.evaluate((msg) => window.receive(msg), mediaEcho), 'done');
	assert.equal(await page.evaluate(() => window.client.Messages.state.get('initial-id').matrixMedia.filename), 'private-name.webm');
	await assert.rejects(download());
	assert.equal(downloads.length, 0);
	await setLimit(-1);
	assert.deepEqual(await download(), ['video/webm', 'private-video']);
	verifyRequest(downloads[0], 'application/json');
	assert.deepEqual(downloads[0].postDataJSON(), { rid: 'dm', deviceId: registeredDevice, url, size });
	for (const invalid of [
		{ contentType: 'text/plain' },
		{ headers: { 'content-length': String(size + 1) } },
		{ status: 307, headers: { location: `${api}.download` } },
	]) {
		response = { contentType: binary, body: ciphertext, ...invalid };
		await assert.rejects(download());
	}
	assert.equal(downloads.length, 4);

	await page.evaluate(
		async ({ bob, roomId }) => {
			window.joinChannel(roomId);
			window.bob = await window.client.MatrixDevice.open(bob, 'BOB', (op, body) => window.relay(bob, 'BOB', op, body));
			await window.bob.sync();
			await Promise.all([window.send('channel', 'first'), window.send('dm', 'second')]);
		},
		{ bob, roomId: channel.roomId },
	);
	const first = localEcho('first');
	assert(roomless.has('backupKeys'), 'automatic backup during encrypted sends must use the account route');
	assert.notEqual(first.content.session_id, echo.content.session_id);
	const readChannel = (peer, message) =>
		page.evaluate(
			({ peer, roomId, message }) =>
				window[peer].decrypt(roomId, {
					type: 'm.room.encrypted',
					content: message.content,
					event_id: message.federation.eventId,
					sender: message.federation.sender,
					origin_server_ts: message.federation.originServerTs,
				}),
			{ peer, roomId: channel.roomId, message },
		);
	assert.equal(await readChannel('bob', first), 'private-text-first');
	assert.equal(await page.evaluate((msg) => window.receive(msg), first), 'done');
	assert.equal(await page.evaluate((msg) => window.receive(msg), localEcho('second')), 'done');

	dm.audience = '3'.repeat(64);
	await page.evaluate(() => window.send('dm', 'audience-change'));
	assert.notEqual(outgoing.get('audience-change').content.session_id, outgoing.get('second').content.session_id);

	channel.peers.push(peers[1]);
	channel.membership = 'b'.repeat(64);
	await page.evaluate(() => window.send('channel', 'joined'));
	const joined = localEcho('joined');
	assert.notEqual(joined.content.session_id, first.content.session_id);
	assert.equal(await readChannel('alice', joined), 'private-text-joined');
	assert.equal(await readChannel('bob', joined), 'private-text-joined');
	const reply = {
		_id: 'reply',
		rid: 'channel',
		t: 'e2e',
		e2e: 'pending',
		content: await page.evaluate(
			({ roomId, peers, membership, encryption }) => window.bob.encrypt(roomId, peers, 'private-text-reply', encryption, membership),
			{ ...channel, encryption },
		),
		federation: { sender: bob, eventId: '$reply', originServerTs: Date.now() },
	};
	assert.equal(await page.evaluate((msg) => window.receive(msg), reply), 'done');
	channel.peers.pop();
	channel.membership = 'c'.repeat(64);
	await page.evaluate(() => window.send('channel', 'left'));
	const left = localEcho('left');
	assert.notEqual(left.content.session_id, joined.content.session_id);
	assert.equal(await readChannel('bob', left), 'private-text-left');
	await assert.rejects(readChannel('alice', left), /Waiting for Matrix room key/);

	await page.route(
		`${api}.download`,
		async (route) => {
			await page.evaluate(() => window.stopMatrix());
			await route.fulfill({ contentType: binary, body: ciphertext });
		},
		{ times: 1 },
	);
	await assert.rejects(download());
	assert.equal(await page.evaluate(() => window.client.captureMatrixLogin()()), false);
	await open();
	await Promise.all([
		page.waitForResponse(
			(response) => {
				if (!response.url().endsWith('/api/v1/federation.e2ee')) return false;
				const { op, rid } = response.request().postDataJSON();
				return op === 'sync' && rid === undefined;
			},
			{ timeout: 10000 },
		),
		page.evaluate((roomId) => {
			window.joinChannel(roomId);
			window.client.wakeMatrix();
		}, channel.roomId),
	]);
	for (const msg of [received, echo, first, joined, left, reply]) {
		assert.equal(await page.evaluate((msg) => window.receive(msg), msg), 'done');
		assert.equal(await page.evaluate((mid) => window.client.Messages.state.get(mid).msg, msg._id), `private-text-${msg._id}`);
	}

	await t.test(
		'independent login enrolls without a room, requires the exact fingerprint and cannot enroll again after revocation',
		async (login) => {
			const other = await browser.newPage();
			await other.route('**/*', routeRequest);
			const list = (target) => target.evaluate(() => window.client.listMatrixDevices());
			const enroll = async () => {
				await other.goto('https://matrix.test/');
				await other.evaluate(async () => {
					localStorage.setItem('Meteor.userId', 'admin');
					localStorage.setItem('Meteor.loginToken', 'another-disposable-session');
					window.client = await import('/client.js');
					window.stopMatrix = window.client.startMatrix(true);
				});
				return list(other);
			};
			const pending = await enroll();
			assert.equal(pending.primaryDeviceId, registeredDevice);
			const sibling = pending.devices.find(({ deviceId }) => deviceId === pending.currentDeviceId);
			assert.equal(sibling.status, 'pending');
			assert.match(sibling.fingerprint, /^[A-Za-z0-9+/]{43}$/);
			const status = async () => (await list(other)).devices.find(({ deviceId }) => deviceId === sibling.deviceId).status;
			const approve = (fingerprint) =>
				page.evaluate(({ id, fingerprint }) => window.client.approveMatrixDevice(id, fingerprint), {
					id: sibling.deviceId,
					fingerprint,
				});
			await assert.rejects(approve(`${sibling.fingerprint} `));
			assert.equal(await status(), 'pending');
			await approve(sibling.fingerprint);
			assert.equal(await status(), 'active');
			await login.test('roomless transfer restores pending history in the open client without a reload', async () => {
				const pending = await other.evaluate(
					async ({ roomId, encryption, received }) => {
						const { Rooms, Subscriptions, Messages, onClientMessageReceived } = window.client;
						Rooms.state.store({ _id: 'dm', t: 'd', federated: true, federation: { version: 1, mrid: roomId, origin: 'hs1', encryption } });
						Subscriptions.state.store({ _id: 'subscription', rid: 'dm' });
						const result = await onClientMessageReceived(received);
						Messages.state.store(result);
						return [result.e2e, result.matrixError];
					},
					{ roomId, encryption, received },
				);
				assert.deepEqual(pending, ['pending', 'recovery']);
				await other.evaluate(() => window.client.matrixGossip({ type: 'request' }));
				await page.evaluate((id) => window.client.matrixGossip({ type: 'provide', deviceId: id }), sibling.deviceId);
				await other.evaluate(() => window.client.matrixGossip());
				await other.evaluate(async () => {
					await window.client.restoreMatrixKeys();
					window.client.wakeMatrix();
				});
				for (const op of ['controlSend', 'controlSync', 'controlAck', 'restoreKeys'])
					assert(roomless.has(op), `missing account operation ${op}`);
				await other.waitForFunction(() => window.client.Messages.state.get('in')?.msg === 'private-text-in', null, { timeout: 10000 });
			});
			dm.deviceRevision = 'f'.repeat(64);
			await page.evaluate(() => window.send('dm', 'after-approval'));
			assert.notEqual(outgoing.get('after-approval').content.session_id, outgoing.get('audience-change').content.session_id);
			await page.evaluate((id) => window.client.revokeMatrixDevice(id), sibling.deviceId);
			assert(!(await list(page)).devices.some(({ deviceId }) => deviceId === sibling.deviceId));
			await Promise.all([
				other.waitForResponse(
					(response) => {
						if (!response.url().endsWith('/federation.e2ee')) return false;
						const { op, rid } = response.request().postDataJSON();
						return op === 'info' && !rid;
					},
					{ timeout: 5000 },
				),
				other.evaluate(() => window.dispatchEvent(new Event('online'))),
			]);
			await assert.rejects(list(other), /revoked/);
			await assert.rejects(
				other.evaluate(() => window.client.backupMatrixKeys()),
				/revoked/,
			);
			await other.evaluate(() => window.stopMatrix());
			await assert.rejects(enroll(), /revoked/);
			dm.deviceRevision = '1'.repeat(64);
			await page.evaluate(() => window.send('dm', 'after-revocation'));
			assert.notEqual(outgoing.get('after-approval').content.session_id, outgoing.get('after-revocation').content.session_id);
			await page.evaluate(() => window.stopMatrix());
			await assert.rejects(list(page), /session/);
		},
	);
});
