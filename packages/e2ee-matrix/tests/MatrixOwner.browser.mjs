import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { chromium } from 'playwright';
import { build } from 'vite';

import { directory } from './directory.mjs';

const source = resolve(process.env.MATRIX_SOURCE || resolve(import.meta.dirname, '../src'));
const appStorage = resolve(import.meta.dirname, '../../../apps/meteor/client/lib/e2ee/matrixStorage.ts');

async function soleOwner(pages) {
	const states = await Promise.all(pages.map((page) => page.evaluate(() => window.owner.isOwner)));
	assert.equal(states.filter(Boolean).length, 1);
	return pages[states.indexOf(true)];
}

async function tabs(t, count) {
	const { output } = await build({
		configFile: false,
		base: './',
		logLevel: 'error',
		resolve: { alias: [{ find: /^@rocket\.chat\/e2ee-matrix\/(.+)$/, replacement: `${source}/$1.ts` }] },
		plugins: [
			{
				name: 'matrix-owner-test',
				resolveId(id) {
					if (id === 'owner-test') return `\0${id}`;
				},
				load(id) {
					if (id === '\0owner-test')
						return `
					import '${appStorage}';
					export * from '${source}/MatrixOwner.ts';
					export { parkMatrixLogin, finishMatrixResume } from '${source}/MatrixLogin.ts';
					export { matrixOwnerLock } from '${source}/MatrixStorage.ts';
					export * from '${source}/MatrixDevice.ts';`;
				},
			},
		],
		build: {
			write: false,
			rolldownOptions: { input: 'owner-test', preserveEntrySignatures: 'strict', output: { entryFileNames: 'owner.js' } },
		},
	});
	const browser = await chromium.launch();
	t.after(() => browser.close());
	const context = await browser.newContext();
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
	const relay = directory();
	const calls = [];
	await context.exposeFunction('relay', (tab, current, op, body) => {
		calls.push({ tab, current, op });
		return relay.request(current.userId, current.deviceId, op, body);
	});
	const pages = await Promise.all(
		Array.from({ length: count }, async (_, tab) => {
			const page = await context.newPage();
			await page.goto('https://matrix.test/');
			await page.evaluate(async (tab) => {
				const { MatrixOwner, MatrixDevice, MatrixIdentityChangedError, matrixOwnerLock } = await import('/owner.js');
				window.sent = [];
				const post = BroadcastChannel.prototype.postMessage;
				BroadcastChannel.prototype.postMessage = function (message) {
					window.sent.push({ channel: this, message });
					post.call(this, message);
				};
				window.account = { userId: '@test:rc', deviceId: 'SAMELOGIN' };
				window.lock = matrixOwnerLock(window.account.deviceId);
				window.room = { ...window.account, rid: `room${tab}`, deviceRevision: `revision${tab}` };
				window.tab = tab;
				window.opens = 0;
				window.grants = 0;
				window.wakes = 0;
				window.MatrixIdentityChangedError = MatrixIdentityChangedError;
				localStorage.setItem('Meteor.loginToken', 'only-for-ownership-tests');
				window.start = () => {
					window.owner = new MatrixOwner(
						window.account.deviceId,
						async ({ userId, deviceId }, current) => {
							window.opens++;
							window.current = current;
							window.device = await MatrixDevice.open(userId, deviceId, (op, body) => window.relay(tab, current(), op, body));
							return window.device;
						},
						(active) => {
							if (active) window.grants++;
						},
						() => window.wakes++,
					);
				};
				window.list = () =>
					window.owner.run(window.room, async (device) => {
						await device.publish();
						return device.devices();
					});
			}, tab);
			return page;
		}),
	);
	const lists = await Promise.all(
		pages.map((page) =>
			page.evaluate(() => {
				window.start();
				return window.list();
			}),
		),
	);
	for (const list of lists) {
		assert.equal(list.currentDeviceId, 'SAMELOGIN');
		assert.equal(list.devices[0].status, 'active');
		assert.equal(list.devices[0].fingerprint, lists[0].devices[0].fingerprint);
	}
	const owner = await soleOwner(pages);
	return { calls, pages, owner, followers: pages.filter((page) => page !== owner), fingerprint: lists[0].devices[0].fingerprint };
}

test(
	'five tabs share one real OlmMachine, preserve scoped operations and keep private RPC data off the wire',
	{ timeout: 20000 },
	async (t) => {
		const { calls, pages, owner, followers } = await tabs(t, 5);
		assert.equal(new Set(calls.map(({ tab }) => tab)).size, 1);
		assert.equal(calls[0].tab, pages.indexOf(owner));
		for (const page of pages) {
			const expected = Number(page === owner);
			assert.deepEqual(await page.evaluate(() => [window.opens, window.grants]), [expected, expected]);
		}
		const before = calls.length;
		await Promise.all(
			pages.map((page) =>
				page.evaluate(() =>
					window.owner.run(window.room, async (device) => {
						await device.devices();
						await device.devices();
					}),
				),
			),
		);
		const rooms = calls
			.slice(before)
			.filter(({ op }) => op === 'devices')
			.map(({ current }) => [current.rid, current.deviceRevision]);
		assert.deepEqual(
			rooms.filter((_, n) => n % 2 === 0).sort(),
			pages.map((_, n) => [`room${n}`, `revision${n}`]),
		);
		for (let n = 0; n < rooms.length; n += 2) assert.deepEqual(rooms[n + 1], rooms[n]);
		await owner.evaluate(() => window.owner.synced());
		await Promise.all(followers.map((page) => page.waitForFunction(() => window.wakes === 1)));
		assert.equal(await owner.evaluate(() => window.wakes), 0);
		const [follower] = followers;
		assert.deepEqual(await owner.evaluate(() => window.current()), { userId: '@test:rc', deviceId: 'SAMELOGIN' });
		await owner.evaluate(() => {
			window.writes = 0;
			window.device.revoke = async () => {
				window.writes++;
			};
		});
		await follower.evaluate(async () => {
			await window.owner.run(window.account, (device) => device.revoke('REPLAY'));
			for (const { channel, message } of window.sent.slice()) channel.postMessage(message);
			await window.list();
		});
		assert.equal(await owner.evaluate(() => window.writes), 1);
		const key = await follower.evaluate(() => window.owner.run(window.account, (device) => device.setupRecovery()));
		assert(key.length > 20);
		await assert.rejects(follower.evaluate(() => window.owner.run(window.account, (device) => device.recover('private-recovery-input'))));
		for (const page of pages) {
			const exposed = await page.evaluate((key) => {
				const messages = JSON.stringify(window.sent, (_, value) =>
					value instanceof ArrayBuffer ? new TextDecoder().decode(value) : value,
				);
				return [key, 'only-for-ownership-tests', 'private-recovery-input'].some((secret) => messages.includes(secret));
			}, key);
			assert.equal(exposed, false);
		}
		await owner.evaluate(() => {
			window.device.verification = async (_, { bytes, flowId }) => {
				if (flowId !== 'displayed-flow' || !(bytes instanceof Uint8ClampedArray)) throw new Error('Missing QR transaction or bytes');
				return { qr: bytes };
			};
			window.device.encrypt = async () => {
				throw new window.MatrixIdentityChangedError();
			};
		});
		assert.equal(
			await follower.evaluate(async () => {
				const { qr } = await window.owner.run(window.account, (device) =>
					device.verification('@peer:rc', {
						type: 'scan',
						flowId: 'displayed-flow',
						bytes: new Uint8ClampedArray([0, 255]),
					}),
				);
				return qr instanceof Uint8ClampedArray && qr[1] === 255;
			}),
			true,
		);
		assert.equal(
			await follower.evaluate(() =>
				window.owner.run(window.room, (device) => device.encrypt()).catch((error) => error instanceof window.MatrixIdentityChangedError),
			),
			true,
		);
		await assert.rejects(
			follower.evaluate(() => window.owner.run({ ...window.room, userId: '@else:rc' }, (device) => device.devices())),
			/identity changed/,
		);
	},
);

test(
	'owner loss rejects the in-flight write once; takeover keeps the identity and does not replay the write',
	{ timeout: 20000 },
	async (t) => {
		const { owner, followers, fingerprint } = await tabs(t, 3);
		await owner.evaluate(() => {
			window.device.revoke = async () => {
				window.started = true;
				return new Promise(() => {});
			};
		});
		const [sender] = followers;
		const result = sender.evaluate(() =>
			window.owner
				.run(window.account, (device) => device.revoke('SECOND'))
				.then(
					() => 'unexpected success',
					(error) => error.message,
				),
		);
		await owner.waitForFunction(() => window.started);
		const renderer = await owner.context().newCDPSession(owner);
		const crashed = owner.waitForEvent('crash');
		void renderer.send('Page.crash').catch(() => undefined);
		await crashed;
		assert.match(await result, /owner changed/i);
		const successor = await soleOwner(followers);
		const other = followers.find((page) => page !== successor);
		const list = await other.evaluate(() => window.list());
		assert.equal(list.devices[0].fingerprint, fingerprint);
		assert.deepEqual(await successor.evaluate(() => [window.opens, window.grants]), [1, 1]);
		await successor.evaluate(() => {
			const close = window.device.close.bind(window.device);
			window.device.close = async () => {
				await new Promise((resolve) => {
					window.finishClose = resolve;
				});
				await close();
			};
			window.closing = window.owner.close();
		});
		await successor.waitForFunction(() => Boolean(window.finishClose));
		assert.equal(await other.evaluate(async () => (await navigator.locks.query()).held.some(({ name }) => name === window.lock)), true);
		await successor.evaluate(() => {
			window.finishClose();
			return window.closing;
		});
		await other.waitForFunction(() => window.owner.isOwner);
		assert.equal((await other.evaluate(() => window.list())).devices[0].fingerprint, fingerprint);
	},
);

test('neither owner nor follower can use a login after its deadline before the next timer tick', async (t) => {
	const {
		owner,
		followers: [follower],
	} = await tabs(t, 2);
	await owner.evaluate(() => localStorage.setItem('Meteor.loginTokenExpires', new Date(0).toISOString()));
	for (const tab of [owner, follower]) {
		await assert.rejects(
			tab.evaluate(() => window.list()),
			/session ended/,
		);
	}
});

test('a late owner shutdown cannot clear backups for a parked or already reclaimed device', { timeout: 20000 }, async (t) => {
	const { owner, fingerprint } = await tabs(t, 1);
	for (const resumed of [false, true]) {
		const retired = await owner.evaluate(async (resumed) => {
			const { parkMatrixLogin, finishMatrixResume } = await import('/owner.js');
			const device = JSON.stringify([window.account.userId, window.account.deviceId]);
			localStorage.setItem('Meteor.userId', 'uid');
			localStorage.setItem('rc-matrix:last-device', device);
			const close = window.device.close.bind(window.device);
			let retired;
			window.device.close = (revoked) => {
				retired = revoked;
				return close(revoked);
			};
			parkMatrixLogin();
			localStorage.removeItem('Meteor.loginToken');
			if (resumed) {
				localStorage.setItem('Meteor.loginToken', 'reclaimed');
				finishMatrixResume(device);
			}
			await window.owner.close(true);
			if (!resumed) {
				localStorage.setItem('Meteor.loginToken', 'second-login');
				finishMatrixResume(device);
			}
			window.start();
			return retired;
		}, resumed);
		assert.equal(retired, false);
		assert.equal((await owner.evaluate(() => window.list())).devices[0].fingerprint, fingerprint);
	}
});

test('restored tabs rejoin after same-token renewal but not while expired or closed', { timeout: 20000 }, async (t) => {
	const {
		owner,
		followers: [returning, closed],
		fingerprint,
	} = await tabs(t, 3);
	await Promise.all(
		[returning, closed].map((tab) => tab.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })))),
	);
	await owner.evaluate(() => localStorage.setItem('Meteor.loginTokenExpires', new Date(0).toISOString()));
	for (const page of [returning, closed]) {
		await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
		await assert.rejects(
			page.evaluate(() => window.list()),
			/session ended/,
		);
	}
	await closed.evaluate(() => window.owner.close());
	await owner.evaluate(() => localStorage.setItem('Meteor.loginTokenExpires', new Date(Date.now() + 60_000).toISOString()));
	await owner.evaluate(() => window.owner.close());
	await returning.waitForFunction(() => window.owner.isOwner, undefined, { timeout: 3000 });
	assert.equal((await returning.evaluate(() => window.list())).devices[0].fingerprint, fingerprint);
	await assert.rejects(
		closed.evaluate(() => window.list()),
		/session ended/,
	);
});

test(
	'departing tabs reject stale replies, rejoin after restoration and retire the whole login on revocation',
	{ timeout: 20000 },
	async (t) => {
		const {
			owner,
			followers: [follower],
		} = await tabs(t, 2);
		await owner.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
		await follower.waitForFunction(() => window.owner.isOwner);
		await owner.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
		await owner.evaluate(() => window.list());
		await follower.evaluate(() => {
			const devices = window.device.devices.bind(window.device);
			window.device.devices = async () => {
				const value = await devices();
				await new Promise((resolve) => {
					window.release = resolve;
				});
				return value;
			};
		});
		const stale = owner.evaluate(() =>
			window.list().then(
				() => false,
				() => true,
			),
		);
		await follower.waitForFunction(() => Boolean(window.release));
		await owner.evaluate(() => window.owner.close(true));
		await follower.evaluate(() => window.release());
		assert.equal(await stale, true);
		await follower.waitForFunction(async () => !(await navigator.locks.query()).held.some(({ name }) => name === window.lock));
		await assert.rejects(
			follower.evaluate(() => window.list()),
			/session ended/,
		);
		await assert.rejects(
			follower.evaluate(() => {
				Object.defineProperty(navigator, 'locks', { value: undefined });
				window.start();
			}),
			/secure cross-tab coordination/,
		);
		await assert.rejects(
			owner.evaluate(() => {
				delete window.BroadcastChannel;
				window.start();
			}),
			/secure cross-tab coordination/,
		);
	},
);
