import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { chromium } from 'playwright';
import { build } from 'vite';

import { directory } from './directory.mjs';

const source = resolve(process.env.MATRIX_SOURCE || resolve(import.meta.dirname, '../src'));
const scope = { uid: 'rocket-owner', userId: '@owner:rc1', deviceId: 'WEB' };
const otherUid = { ...scope, uid: 'second-login' };
const otherUser = { ...scope, userId: '@other:rc1' };
const otherDevice = { ...scope, deviceId: 'PHONE' };

async function open(t) {
	const journal = resolve(source, 'MatrixOutboxJournal.ts');
	const { output } = await build({
		configFile: false,
		base: './',
		logLevel: 'error',
		plugins: [
			{
				name: 'matrix-outbox-test',
				resolveId(id) {
					if (id === 'outbox-test') return `\0${id}`;
				},
				load(id) {
					if (id === '\0outbox-test')
						return `
					export { MatrixDevice } from '${source}/MatrixDevice.ts';
					export { clearMatrixLogin } from '${source}/MatrixStorage.ts';
					${existsSync(journal) ? `export * from '${journal}';` : ''}`;
				},
			},
		],
		build: {
			write: false,
			rolldownOptions: { input: 'outbox-test', preserveEntrySignatures: 'strict', output: { entryFileNames: 'outbox.js' } },
		},
	});
	const browser = await chromium.launch();
	t.after(() => browser.close());
	const context = await browser.newContext();
	await context.exposeFunction('relay', directory({ failFirstSend: false }).request);
	await context.route('**/*', (route) => {
		const { pathname, origin } = new URL(route.request().url());
		if (origin !== 'https://matrix.test') return route.abort();
		if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
		const file = output.find(({ fileName }) => `/${fileName}` === pathname);
		if (!file) return route.abort();
		return file.type === 'chunk'
			? route.fulfill({ contentType: 'text/javascript', body: file.code })
			: route.fulfill({ contentType: 'application/wasm', body: Buffer.from(file.source) });
	});
	await context.addInitScript((owner) => {
		window.owner = owner;
		window.api = () => import('/outbox.js');
		window.inspectStore = async (name, action) => {
			const opened = Promise.withResolvers();
			const open = indexedDB.open('rc-matrix-outbox');
			open.onsuccess = () => opened.resolve(open.result);
			open.onerror = () => opened.reject(open.error);
			const db = await opened.promise;
			const tx = db.transaction(name, 'readwrite');
			const store = tx.objectStore(name);
			const keys = store.getAllKeys();
			const rows = store.getAll();
			let result;
			rows.onsuccess = () => {
				result = action(rows.result, keys.result, store);
			};
			db.close();
			const done = Promise.withResolvers();
			tx.oncomplete = () => done.resolve(result);
			tx.onabort = () => done.reject(tx.error);
			return done.promise;
		};
	}, scope);
	const newTab = async () => {
		const page = await context.newPage();
		await page.goto('https://matrix.test/');
		return page;
	};
	return { page: await newTab(), newTab };
}

// Exercise real Rust output without ever manufacturing a timeline event to recover the preview.
async function seal(page) {
	return page.evaluate(async () => {
		const { MatrixDevice } = await window.api();
		const { userId, deviceId } = window.owner;
		const users = [userId, '@recipient:rc2'];
		const devices = await Promise.all(
			users.map(async (user) => {
				const device = await MatrixDevice.open(user, deviceId, (op, body) => window.relay(user, deviceId, op, body));
				await device.publish();
				return device;
			}),
		);
		await Promise.all(devices.map((device) => device.sync()));
		const roomId = '!pair:rc1';
		const result = [];
		for (const destination of [
			undefined,
			{ replyTo: '$chosen' },
			{ thread: '$root', previous: '$latest' },
			{ thread: '$root', replyTo: '$chosen' },
		]) {
			const _id = `message-${result.length}`;
			const text = `private draft ${_id}\n\uFEFF日本語`;
			// Cover the first Megolm index whose high bits change the third base64 character.
			if (result.length === 3) {
				for (let index = result.length; index < 64; index++) await devices[0].encrypt(roomId, users, text);
			}
			const content = await devices[0].encrypt(roomId, users, text, undefined, undefined, undefined, destination);
			const message = { _id, rid: 'dm', t: 'e2e', e2e: 'pending', content };
			if (destination?.thread) message.tmid = 'root';
			if (destination?.thread && destination.replyTo) message.tshow = true;
			const body = { message, matrixDeviceRevision: '1'.repeat(64), matrixAudience: '2'.repeat(64) };
			if (destination?.thread) body.matrixMembership = '3'.repeat(64);
			result.push({ text, roomId, ts: Date.now() + result.length, body });
		}
		return result;
	});
}

const save = (page, record, identity = scope) =>
	page.evaluate(async ([id, row]) => (await window.api()).saveOutbox(id, row), [identity, record]);
const read = (page, identity = scope) => page.evaluate(async (id) => (await window.api()).readOutbox(id), identity);
const has = (page, id) => page.evaluate(async (mid) => (await window.api()).hasOutbox(window.owner, mid), id);

test('a reviewed send atomically replaces the old sealed row across tabs', async (t) => {
	const { page, newTab } = await open(t);
	const second = await newTab();
	const [original, next, other] = await seal(page);
	const id = original.body.message._id;
	const replace = (tab, row) =>
		tab.evaluate(async ([record, old]) => (await window.api()).saveOutbox(window.owner, record, old), [row, id]);
	await save(page, original);
	await save(page, other);
	await assert.rejects(replace(second, other));
	assert.deepEqual(await read(page), [original, other]);
	await replace(page, next);
	await page.reload();
	assert.deepEqual(await read(second), [next, other]);
	await assert.rejects(replace(second, { ...original, body: { ...original.body, message: { ...original.body.message, _id: 'stale' } } }));
	assert.deepEqual(await read(page), [next, other]);
});

test('Matrix sealed text outbox in Chromium', async (t) => {
	const { page, newTab } = await open(t);
	const records = await seal(page);
	const [plain, quote, thread, both] = records;
	const phone = structuredClone(plain);
	if (phone.body.message.content.device_id) phone.body.message.content.device_id = otherDevice.deviceId;
	const id = plain.body.message._id;
	const second = await newTab();
	await Promise.all(records.map((record, i) => save(i % 2 ? page : second, record)));

	await t.test('reload recovers exact bytes and previews with a nonexportable key, without clear drafts', async () => {
		await page.reload();
		assert.deepEqual(await read(page), records);
		assert.equal(await has(page, id), true);
		const raw = await page.evaluate(async () => ({
			keys: await window.inspectStore('keys', (keys) => keys.map((key) => [key.algorithm.name, key.algorithm.length, key.extractable])),
			rows: await window.inspectStore('pending', (rows) =>
				rows.map(({ iv, preview, ...metadata }) => ({
					metadata,
					iv: [...iv],
					preview: new TextDecoder().decode(preview),
				})),
			),
			storage: [localStorage, sessionStorage].map((storage) => Object.entries(storage)),
		}));
		assert.deepEqual(raw.keys, [['AES-GCM', 256, false]]);
		assert.equal(new Set(raw.rows.map((row) => row.iv.join(','))).size, records.length);
		assert(!JSON.stringify(raw).includes('private draft'));
		assert.deepEqual(
			raw.rows.map(({ metadata }) => metadata.body),
			records.map(({ body }) => body),
		);
	});

	await t.test('rejects clear fields, media, edits, device mismatches and invalid authorization before writing', async () => {
		for (const mutate of [
			(body) => {
				body.token = 'private token';
			},
			(body) => {
				body.matrixMediaId = 'file';
			},
			(body) => {
				body.matrixMembership = 'private token';
			},
			({ message }) => {
				message.msg = 'secret';
			},
			({ message }) => {
				message.content.body = 'secret';
			},
			({ message }) => {
				message.content.device_id = 'OTHER';
			},
			({ message }) => {
				message.content.ciphertext = 'clear text';
			},
			({ message }) => {
				message.content['m.relates_to'] = { rel_type: 'm.replace', event_id: '$target' };
			},
			({ message }) => {
				message.content['m.relates_to']['m.in_reply_to'].cookie = 'secret';
			},
			({ message }) => {
				delete message.tmid;
			},
		]) {
			const row = structuredClone(both);
			row.body.message._id = 'bad';
			mutate(row.body);
			await assert.rejects(save(page, row));
			assert.equal(await has(page, 'bad'), false);
		}
	});

	await t.test('concurrent duplicates preserve the original; changed bytes or preview cannot replace it', async () => {
		const changed = structuredClone(quote);
		changed.body.message._id = id;
		await Promise.all([save(page, plain), save(second, { ...plain, ts: plain.ts + 1 })]);
		await assert.rejects(save(page, changed));
		await assert.rejects(save(page, { ...plain, text: 'different preview' }));
		assert.deepEqual(await read(second), records);
		await second.evaluate(async (mid) => (await window.api()).deleteOutbox(window.owner, mid), id);
		assert.equal(await has(page, id), false);
		await page.reload();
		assert.deepEqual(await read(page), [quote, thread, both]);
	});

	await t.test('valid-looking changes to identity, authorization, relation, room, time or preview never reach retry', async () => {
		const result = await page.evaluate(async (ciphertext) => {
			const { readOutbox } = await window.api();
			const visible = [];
			for (const mutate of [
				(row) => {
					row.body.matrixAudience = 'a'.repeat(64);
				},
				(row) => {
					row.body.matrixMembership = 'b'.repeat(64);
				},
				(row) => {
					row.body.matrixDeviceRevision = 'c'.repeat(64);
				},
				(row) => {
					row.body.message.rid = 'replacement';
				},
				(row) => {
					row.body.message.content.ciphertext = ciphertext;
				},
				(row) => {
					row.body.message.content['m.relates_to'].event_id = '$elsewhere';
				},
				(row) => {
					row.roomId = '!another:rc1';
				},
				(row) => {
					row.ts += 1;
				},
				(row) => {
					row.ts = 1n;
				},
				(row) => {
					new Uint8Array(row.preview)[0] ^= 1;
				},
			]) {
				let original;
				await window.inspectStore('pending', (rows, _keys, store) => {
					original = structuredClone(rows[1]);
					mutate(rows[1]);
					store.put(rows[1]);
				});
				visible.push((await readOutbox(window.owner)).map(({ body }) => body.message._id));
				await window.inspectStore('pending', (_rows, _keys, store) => store.put(original));
			}
			return visible;
		}, plain.body.message.content.ciphertext);
		for (const ids of result) assert.deepEqual(ids, [quote.body.message._id, both.body.message._id]);
		await page.evaluate(async (uid) => {
			await window.inspectStore('keys', ([key], _keys, store) => {
				store.put(key, [window.owner.userId, window.owner.deviceId, uid]);
			});
			await window.inspectStore('pending', ([row], _keys, store) => {
				store.put({ ...row, uid });
			});
		}, otherUid.uid);
		assert.deepEqual(await read(page, otherUid), [], 'moving both a row and its key cannot change the authenticated owner');
	});

	await t.test('each Rocket.Chat UID, Matrix user and device is isolated, even with missing or corrupt keys', async () => {
		for (const identity of [otherUid, otherUser, otherDevice]) assert.deepEqual(await read(page, identity), []);
		await save(page, plain, otherUid);
		await save(page, plain, otherUser);
		await save(page, phone, otherDevice);
		await page.evaluate(async () =>
			window.inspectStore('keys', (_values, keys, store) => {
				store.delete(keys.find((key) => key.includes('second-login')));
				store.put(
					'invalid',
					keys.find((key) => key.includes('WEB') && key.includes('@owner:rc1') && key.includes('rocket-owner')),
				);
			}),
		);
		assert.deepEqual(await read(page), []);
		assert.deepEqual(await read(page, otherUid), []);
		assert.deepEqual(await read(page, otherUser), [plain]);
		assert.deepEqual(await read(page, otherDevice), [phone]);
		assert.equal(await has(page, thread.body.message._id), true);
		await assert.rejects(save(page, thread));
	});

	await t.test('retirement purges all UID aliases for one Matrix login and blocks writes already encrypting in another tab', async () => {
		await second.evaluate(
			async ([identity, record]) => {
				const { saveOutbox } = await window.api();
				const started = Promise.withResolvers();
				const resume = Promise.withResolvers();
				const encrypt = crypto.subtle.encrypt.bind(crypto.subtle);
				crypto.subtle.encrypt = async (...args) => {
					started.resolve();
					await resume.promise;
					return encrypt(...args);
				};
				window.resume = resume.resolve;
				window.late = saveOutbox(identity, record).then(
					() => true,
					() => false,
				);
				await Promise.race([
					started.promise,
					window.late.then(() => {
						throw new Error('Save did not reach encryption');
					}),
				]);
			},
			[{ ...scope, uid: 'in-flight' }, plain],
		);
		await page.evaluate(async () => (await window.api()).clearMatrixLogin(window.owner.userId, window.owner.deviceId));
		assert.equal(
			await second.evaluate(() => {
				window.resume();
				return window.late;
			}),
			false,
		);
		await page.reload();
		await assert.rejects(save(page, plain));
		assert.equal(await has(page, thread.body.message._id), false);
		assert.deepEqual(await read(page, otherUser), [plain]);
		assert.deepEqual(await read(page, otherDevice), [phone]);
		const remaining = await page.evaluate(async () => window.inspectStore('pending', (rows) => rows.map(({ body }) => body.message._id)));
		assert.deepEqual(remaining, [id, id]);
		const keys = await page.evaluate(async () =>
			window.inspectStore('keys', (values, keys) => keys.filter((_, i) => values[i] instanceof CryptoKey)),
		);
		assert.deepEqual(keys.sort(), [otherUser, otherDevice].map(({ userId, deviceId, uid }) => [userId, deviceId, uid]).sort());
	});
});
