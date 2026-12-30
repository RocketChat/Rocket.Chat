import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { chromium } from 'playwright';
import { build } from 'vite';

const input = resolve(process.env.MATRIX_SOURCE || resolve(import.meta.dirname, '../src'), 'MatrixBackupQueue.ts');
const store = 'rc-matrix:["@owner:rc1","A"]';

async function network(page, online) {
	await page.evaluate(
		(event) => {
			window.changed = new Promise((done) => window.addEventListener(event, () => done(), { once: true }));
		},
		online ? 'online' : 'offline',
	);
	await page.context().setOffline(!online);
	await page.evaluate(() => window.changed);
}

test('Matrix backups survive browser interruption without a new room event', async (t) => {
	assert(existsSync(input), 'No durable Matrix backup queue to resume failed writes after reload');
	const { output } = await build({
		configFile: false,
		logLevel: 'error',
		build: { write: false, rolldownOptions: { input, preserveEntrySignatures: 'strict' } },
	});
	const browser = await chromium.launch();
	t.after(() => browser.close());

	async function open(ctx) {
		const page = await browser.newPage();
		ctx.after(() => page.close());
		await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
		await page.route('**/*', (route) => {
			const { origin, pathname } = new URL(route.request().url());
			if (origin !== 'https://matrix.test') return route.abort();
			if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
			if (pathname === '/queue.js') return route.fulfill({ contentType: 'text/javascript', body: output[0].code });
			return route.abort();
		});
		await page.goto('https://matrix.test/');
		await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
		const initialize = () =>
			page.evaluate(async (key) => {
				const { MatrixBackupQueue } = await import('/queue.js');
				window.attempts = [];
				window.openQueue = (id = key) =>
					new MatrixBackupQueue(id, async () => {
						window.attempts.push(Date.now());
						if (window.hold) await window.hold.promise;
						if (window.fail) throw new Error('interrupted write');
					});
				window.queue = window.openQueue();
			}, store);
		await initialize();
		return {
			page,
			status: () => page.evaluate(() => window.queue.status()),
			attempts: () => page.evaluate(() => window.attempts),
			reload: async () => {
				await page.reload();
				await initialize();
			},
		};
	}

	await t.test('enrollment catches missed writes; concurrent marks during a slow upload require one more pass', async (ctx) => {
		const { page, status, attempts } = await open(ctx);
		await page.evaluate(() => {
			window.hold = Promise.withResolvers();
			window.queue.start();
		});
		await page.clock.runFor(10);
		assert.equal((await attempts()).length, 1);
		await page.evaluate(() => {
			window.joined = Promise.all([window.queue.runNow(), window.queue.runNow()]);
			window.queue.schedule();
			window.queue.schedule();
		});
		await page.clock.runFor(60_000);
		assert.equal((await attempts()).length, 1);
		assert.equal((await status()).pending, true);
		await page.evaluate(() => {
			window.hold.resolve();
			return window.joined;
		});
		assert.equal((await status()).pending, true);
		await page.clock.runFor(60_000);
		assert.equal((await attempts()).length, 2);
		assert.deepEqual(await status(), { pending: false });
	});

	await t.test('failed work retains its deadline and exponential delay across reload, isolated by account and device', async (ctx) => {
		const { page, reload, status, attempts } = await open(ctx);
		await page.evaluate(() => {
			window.fail = true;
			window.queue.schedule();
			window.queue.schedule();
		});
		await page.clock.runFor(10);
		const first = await status();
		const delay = first.retryAt - (await attempts())[0];
		assert(first.pending && delay > 10);
		assert.equal(
			await page.evaluate(() => {
				const values = Object.values(localStorage);
				return values.length === 1 && Object.values(JSON.parse(values[0])).every(Number.isFinite);
			}),
			true,
			'only numeric job metadata belongs in browser storage',
		);
		await reload();
		assert.deepEqual(await status(), first);
		const other = await page.evaluate(() => {
			const account = window.openQueue('rc-matrix:["@other:rc1","A"]');
			const device = window.openQueue('rc-matrix:["@owner:rc1","B"]');
			return [account.status().pending, device.status().pending];
		});
		assert.deepEqual(other, [false, false]);
		await page.evaluate(() => {
			window.fail = true;
			window.queue.start();
			window.queue.schedule();
		});
		let interval = delay;
		for (let index = 0; index < 10; index++) {
			const { retryAt } = await status();
			await page.clock.runFor(retryAt - (await page.evaluate(() => Date.now())) - 1);
			assert.equal((await attempts()).length, index);
			await page.clock.runFor(1);
			assert.equal((await attempts())[index], retryAt);
			const next = (await status()).retryAt - retryAt;
			if (index < 3) assert.equal(next, interval * 2);
			assert(next >= interval && next <= interval * 2 && next <= 60_000);
			if (index === 9) assert.equal(next, interval, 'retry interval must stop growing');
			interval = next;
		}
		await page.evaluate(() => {
			window.fail = false;
		});
		await page.clock.runFor(interval);
		assert.deepEqual(await status(), { pending: false });
		await reload();
		assert.deepEqual(await status(), { pending: false });
	});

	await t.test('offline waits for connectivity; close cancels reconnect and reload replays interrupted work', async (ctx) => {
		const { page, status, attempts, reload } = await open(ctx);
		await network(page, false);
		await page.evaluate(() => window.queue.start());
		await page.clock.runFor(120_000);
		assert.deepEqual(await attempts(), []);
		assert.equal((await status()).pending, true);
		await network(page, true);
		await page.clock.runFor(10);
		assert.equal((await attempts()).length, 1);
		await page.evaluate(() => {
			window.fail = true;
			window.queue.schedule();
		});
		await page.clock.runFor(10);
		await network(page, false);
		await page.clock.runFor(120_000);
		assert.equal((await attempts()).length, 2);
		await page.evaluate(() => window.queue.close());
		await network(page, true);
		await page.clock.runFor(120_000);
		assert.equal((await attempts()).length, 2);
		await reload();
		assert.equal((await status()).pending, true);
		await page.evaluate(() => {
			window.hold = Promise.withResolvers();
			window.queue.start();
		});
		await page.clock.runFor(10);
		assert.equal((await attempts()).length, 1);
		await reload();
		assert.equal((await status()).pending, true);
		await page.evaluate(() => window.queue.start());
		await page.clock.runFor(10);
		assert.equal((await attempts()).length, 1);
		assert.deepEqual(await status(), { pending: false });
	});

	await t.test('manual attempts share errors, bypass backoff and cancel obsolete retries', async (ctx) => {
		const { page, attempts, status } = await open(ctx);
		const errors = await page.evaluate(async () => {
			window.fail = true;
			window.queue.start();
			const results = await Promise.allSettled([window.queue.runNow(), window.queue.runNow()]);
			return results.map(({ reason }) => reason?.message);
		});
		assert.deepEqual(errors, ['interrupted write', 'interrupted write']);
		assert((await status()).retryAt > (await page.evaluate(() => Date.now())));
		await page.evaluate(() => {
			window.fail = false;
			return window.queue.runNow();
		});
		assert.deepEqual(await status(), { pending: false });
		await page.clock.runFor(120_000);
		const times = await attempts();
		assert.deepEqual(times, [times[0], times[0]]);
	});

	await t.test('a late success after logout cannot erase the reopened login’s retry', async (ctx) => {
		const { page, attempts, reload, status } = await open(ctx);
		await page.evaluate(() => {
			window.hold = Promise.withResolvers();
			window.old = window.queue.runNow();
		});
		await page.evaluate(() => {
			window.queue.close();
			window.queue.schedule();
			window.previous = window.hold;
			window.hold = undefined;
			window.queue = window.openQueue();
			window.fail = true;
			window.queue.start();
		});
		await page.clock.runFor(10);
		const retry = await status();
		assert(retry.pending && retry.retryAt);
		await page.evaluate(() => {
			window.fail = false;
			window.previous.resolve();
			return window.old;
		});
		assert.equal((await attempts()).length, 2);
		await reload();
		assert.deepEqual(await status(), retry);
	});

	await t.test('reset fences an old attempt even when a new generation asks for immediate backup', async (ctx) => {
		const { page, attempts, status, reload } = await open(ctx);
		await page.evaluate(() => {
			window.hold = Promise.withResolvers();
			window.old = window.queue.runNow();
		});
		await page.evaluate(() => {
			window.queue.clear();
			window.next = window.queue.runNow();
		});
		await page.clock.runFor(10);
		assert.equal((await attempts()).length, 1, 'reset must not run a second upload in parallel');
		await page.evaluate(async () => {
			window.hold.reject(new Error('old write failed'));
			window.hold = undefined;
			await Promise.allSettled([window.old]);
			await window.next;
		});
		await page.clock.runFor(120_000);
		assert.equal((await attempts()).length, 2);
		assert.deepEqual(await status(), { pending: false });
		await page.evaluate(() => {
			window.fail = true;
			window.queue.schedule();
		});
		await page.clock.runFor(10);
		await page.evaluate(() => window.queue.clear());
		await page.clock.runFor(120_000);
		assert.equal((await attempts()).length, 3);
		await reload();
		assert.deepEqual(await status(), { pending: false });
	});
});
