import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { chromium } from 'playwright';
import { build } from 'vite';

const input = resolve(process.env.MATRIX_SOURCE || resolve(import.meta.dirname, '../src'), 'MatrixVerification.ts');
const qrHelpers = resolve(import.meta.dirname, '../../../apps/meteor/client/views/account/security/matrixVerificationQr.ts');

async function browser(t) {
	assert(existsSync(input), 'Interactive Matrix verification is not implemented');
	const { output } = await build({
		configFile: false,
		root: import.meta.dirname,
		base: './',
		logLevel: 'error',
		plugins: [
			{
				name: 'verification-test',
				resolveId(id) {
					if (id === 'verification-test') return `\0${id}`;
				},
				load(id) {
					if (id === '\0verification-test')
						return `export * from '${input}';
					export { drawMatrixQr, readMatrixQr } from '${qrHelpers}';
					export { OlmMachine, DeviceId, UserId, KeysUploadRequest, initAsync } from '@matrix-org/matrix-sdk-crypto-wasm';`;
				},
			},
		],
		build: {
			write: false,
			rolldownOptions: { input: 'verification-test', preserveEntrySignatures: 'strict', output: { entryFileNames: 'verification.js' } },
		},
	});
	const instance = await chromium.launch();
	t.after(() => instance.close());
	return async (self) => {
		const page = await instance.newPage();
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
		await page.evaluate(async (self) => {
			const { MatrixVerification, OlmMachine, DeviceId, UserId, KeysUploadRequest, initAsync } = await import('/verification.js');
			await initAsync();
			const check = (ok, message) => {
				if (!ok) throw new Error(message);
			};
			const roots = new Map();
			const devices = new Map();
			const uploads = [];
			function keys(user, viewer) {
				const { master_key, self_signing_key, user_signing_key } = roots.get(user);
				return structuredClone({
					device_keys: { [user]: devices.get(user) },
					master_keys: { [user]: master_key },
					self_signing_keys: { [user]: self_signing_key },
					user_signing_keys: user === viewer ? { [user]: user_signing_key } : {},
					failures: {},
				});
			}
			async function create(user, id) {
				const client = { user, id, events: [] };
				const request = async (op, body) => {
					if (op === 'controlSend') {
						if (client.failDelivery) throw new Error('interrupted send');
						const { type, messages, txnId } = body;
						const { peer } = client;
						check(txnId && /^m\.key\.verification\.(request|ready|start|accept|key|mac|done|cancel)$/.test(type), 'non-verification send');
						check(Object.keys(messages).length === 1 && Object.keys(messages[peer.user]).length === 1, 'untargeted message');
						const content = messages[peer.user][peer.id];
						check(content?.transaction_id && (!content.from_device || content.from_device === id), 'wrong verification target or sender');
						const allowed = {
							request: ['from_device', 'methods', 'timestamp'],
							ready: ['from_device', 'methods'],
							start: [
								'from_device',
								'method',
								'secret',
								'key_agreement_protocols',
								'hashes',
								'message_authentication_codes',
								'short_authentication_string',
							],
							accept: [
								'method',
								'key_agreement_protocol',
								'hash',
								'message_authentication_code',
								'short_authentication_string',
								'commitment',
							],
							key: ['key'],
							mac: ['mac', 'keys'],
							done: [],
							cancel: ['code', 'reason'],
						};
						const fields = allowed[type.split('.').at(-1)];
						check(
							Object.keys(content).every((key) => key === 'transaction_id' || fields.includes(key)),
							`nonstandard ${type} field`,
						);
						peer.events.push({ sender: user, type, content });
						return {};
					}
					const { user: target, id: device } = client.peer;
					const master = roots.get(target).master_key;
					const key = self ? device : Object.values(master.keys)[0];
					check(op === (self ? 'signatures' : 'trustSign') && (!self || id === 'A'), 'unauthorized signature upload');
					const signed = (self ? body : body.signatures)[target];
					check(Object.keys(signed).length === 1 && signed[key]?.signatures[user], 'unexpected signature target');
					const record = self ? devices.get(target)[device] : master;
					record.signatures[user] = { ...record.signatures[user], ...signed[key].signatures[user] };
					uploads.push(id);
					return { failures: {} };
				};
				client.start = async () => {
					const machine = await OlmMachine.initialize(new UserId(user), new DeviceId(id), id);
					client.machine = machine;
					client.verification = new MatrixVerification(machine, request);
				};
				await client.start();
				const { machine } = client;
				for (const item of await machine.outgoingRequests()) {
					if (!(item instanceof KeysUploadRequest)) continue;
					const { device_keys } = JSON.parse(item.body);
					if (!devices.has(user)) devices.set(user, {});
					devices.get(user)[id] = device_keys;
					await machine.markRequestAsSent(item.id, item.type, JSON.stringify({ one_time_key_counts: { signed_curve25519: 50 } }));
				}
				if (!roots.has(user)) {
					const bootstrap = await machine.bootstrapCrossSigning(false);
					roots.set(user, JSON.parse(bootstrap.uploadSigningKeysRequest.body));
					const sig = bootstrap.uploadSignaturesRequest;
					Object.assign(devices.get(user)[id].signatures[user], JSON.parse(sig.body)[user][id].signatures[user]);
					if (sig.id) await machine.markRequestAsSent(sig.id, sig.type, '{"failures":{}}');
				}
				const query = machine.queryKeysForUsers([new UserId(user)]);
				await machine.markRequestAsSent(query.id, query.type, JSON.stringify(keys(user, user)));
				client.step = async (type = 'poll', bytes, flowId = client.displayed) => {
					const { peer } = client;
					const state = await client.verification.step(
						peer.user,
						{ type, deviceId: peer.id, bytes, flowId },
						keys(peer.user, user),
						client.events.splice(0),
					);
					client.displayed = state.flowId;
					check(state.verified === (state.phase === 'done'), 'incorrect verified state');
					return state;
				};
				client.expect = async (phase, action, bytes) => {
					const state = await client.step(action, bytes);
					check(state.phase === phase, `${id} ${action ?? 'poll'}: expected ${phase}, got ${state.phase}`);
					return state;
				};
				client.logout = async () => {
					client.verification.close();
					client.machine.close();
					const stores = (await indexedDB.databases()).filter(({ name }) => name.startsWith(`${id}::matrix-sdk-crypto`));
					check(
						stores.some(({ name }) => name === `${id}::matrix-sdk-crypto`),
						'missing Rust store before logout',
					);
					for (const { name } of stores) {
						await new Promise((resolve, reject) => {
							const deletion = indexedDB.deleteDatabase(name);
							deletion.onblocked = () => reject(new Error('Verification blocked logout'));
							deletion.onerror = () => reject(deletion.error);
							deletion.onsuccess = () => resolve();
						});
					}
				};
				client.reload = async () => {
					client.verification.close();
					client.machine.close();
					await client.start();
					await client.expect('idle');
					const device = await client.machine.getDevice(new UserId(client.peer.user), new DeviceId(client.peer.id), 0);
					let identity;
					try {
						identity = await client.machine.getIdentity(new UserId(client.peer.user));
						check(device.isCrossSigningTrusted() && identity.isVerified(), `${id}: signatures not trusted after reopening`);
						if (self && id === 'A') check(device.isLocallyTrusted(), 'interactive local trust was lost');
					} finally {
						device?.free();
						identity?.free();
					}
				};
				return client;
			}
			const a = await create('@alice:rc1', 'A');
			const b = await create(self ? a.user : '@bob:rc2', 'B');
			a.peer = b;
			b.peer = a;
			window.ready = async (first, second) => {
				const { devices } = await first.expect('requested', 'request');
				check(
					devices.length === 1 &&
						devices[0].deviceId === second.id &&
						devices[0].fingerprint === second.machine.identityKeys.ed25519.toBase64(),
					'incorrect device list',
				);
				await second.expect('incoming');
				await second.expect('ready', 'accept');
				await first.expect('ready');
			};
			window.compare = async (first, second) => {
				await first.expect('waiting', 'sas');
				await second.expect('waiting');
				await first.expect('waiting');
				const left = await second.expect('sas');
				const right = await first.expect('sas');
				check(left.emoji?.length === 7 && left.emoji.every((s, i) => s && s === right.emoji[i]), 'SAS mismatch');
			};
			window.finish = async (second = b, reload = true) => {
				for (let i = 0; i < 4; i++) {
					const left = await a.step();
					const right = await second.step();
					if (left.verified && right.verified) break;
				}
				await a.expect('done');
				await second.expect('done');
				check(uploads.sort().join() === (self ? 'A' : `A,${second.id}`), 'missing or repeated signature upload');
				if (reload) {
					await a.reload();
					await second.reload();
				}
			};
			window.replace = async () => {
				roots.delete(b.user);
				devices.delete(b.user);
				const c = await create(b.user, 'C');
				a.peer = c;
				c.peer = a;
				uploads.length = 0;
				return c;
			};
			Object.assign(window, { a, b, uploads, devices, check, keys, create });
		}, self);
		return page;
	};
}

test('A signed room request can continue over a device-authenticated encrypted SAS exchange', async (t) => {
	const open = await browser(t);
	const page = await open(false);
	await page.evaluate(async () => {
		const { a, b, check, keys, uploads } = window;
		const roomId = '!pair:rc1';
		const controls = [];
		// Rust clients can encrypt ready and all following events even when the request was signed on the timeline.
		for (const client of [a, b]) {
			const { peer, user, id, machine } = client;
			const fingerprint = `${machine.identityKeys.curve25519.toBase64()}:${machine.identityKeys.ed25519.toBase64()}`;
			client.room = {
				roomId,
				events: [],
				changeKey: `change:${id}`,
				send: async (type, content, _master, _signing, timeline) => {
					const event_id = `$event${controls.length}`;
					const event = { type, content, event_id, origin_server_ts: Date.now(), sender: user };
					controls.push({ type, timeline });
					// The responder uses its encrypted room transport from the first reply.
					peer.verification.inbox.receive(roomId, id, fingerprint, peer.user, event);
					return event_id;
				},
			};
			client.step = async (type = 'poll') => {
				const action = { type, flowId: client.displayed, timeline: true };
				const result = await client.verification.roomStep(peer.user, action, keys(peer.user, user), client.room);
				client.displayed = result.flowId;
				return result;
			};
		}
		await a.expect('requested', 'requestRoom');
		await b.expect('incoming');
		await b.expect('ready', 'accept');
		await a.expect('ready');
		await window.compare(a, b);
		await a.expect('waiting', 'confirm');
		check(uploads.length === 0, 'one confirmation granted trust');
		await b.step('confirm');
		await window.finish(b, false);
		check(controls[0].timeline && controls.slice(1).every(({ timeline }) => !timeline), 'sent clear SAS after encrypted ready');
	});
});

test('Missing self-signing keys stop only the affected sibling approval', async (t) => {
	const open = await browser(t);
	const page = await open(true);
	await page.evaluate(async () => {
		const { a, b, ready, compare, finish, uploads, create, check } = window;
		await ready(b, a);
		await compare(b, a);
		await a.step('confirm');
		await b.step('confirm');
		await finish(b, false);
		check(!(await b.machine.crossSigningStatus()).hasSelfSigning, 'expected a signed browser without signing keys');
		uploads.length = 0;
		const c = await create(a.user, 'C');
		b.peer = c;
		c.peer = b;

		const { flowId } = await c.expect('requested', 'request');
		const local = await b.expect('cancelled');
		check(local.deviceId === c.id && local.missingSelfSigning === 'local', 'missing local explanation');
		const [cancel] = c.events.splice(0);
		check(cancel?.type === 'm.key.verification.cancel' && cancel.content.transaction_id === flowId, 'wrong cancellation flow');
		check(cancel.content.code === 'chat.rocket.missing_self_signing' && cancel.content.reason, 'missing signing key cancellation code');
		c.events.push(
			{ ...cancel, sender: '@other:rc1' },
			{ ...cancel, content: { ...cancel.content, transaction_id: 'other-flow' } },
			{ ...cancel, content: { ...cancel.content, from_device: a.id } },
		);
		await c.expect('requested');
		c.events.push(cancel);
		const remote = await c.expect('cancelled');
		check(remote.deviceId === b.id && remote.missingSelfSigning === 'peer', 'missing requester explanation');
		check((await c.expect('cancelled')).missingSelfSigning === 'peer', 'lost requester explanation on refresh');
		check((await b.expect('cancelled')).missingSelfSigning === 'local', 'lost local explanation on refresh');
		check((await b.expect('cancelled', 'request')).missingSelfSigning === 'local', 'started an approval without signing keys');
		check(!uploads.length && !c.events.length && !b.events.length, 'unexpected verification traffic after refusal');

		b.peer = a;
		const ongoing = await b.expect('requested', 'request');
		await a.expect('incoming');
		b.peer = c;
		await c.expect('requested', 'request');
		check((await b.expect('requested')).flowId === ongoing.flowId, 'a refusal interrupted another comparison');
		check((await c.expect('cancelled')).missingSelfSigning === 'peer', 'a busy browser left a pending sibling waiting');
		b.peer = a;
		await a.expect('cancelled', 'cancel');
		await b.expect('cancelled');
		b.peer = c;
		await c.expect('requested', 'request');
		await b.expect('cancelled');
		await c.expect('cancelled');
		c.peer = a;
		a.peer = c;
		await c.expect('requested', 'request');
		c.events.push(cancel);
		await c.expect('requested');
		await a.expect('incoming');
		await a.expect('ready', 'accept');
		await c.expect('ready');
		await compare(c, a);
		await a.step('confirm');
		await c.step('confirm');
		await finish(c, false);

		c.peer = b;
		await b.expect('idle');
		const signed = await b.step('request');
		check(!signed.missingSelfSigning, 'required approval keys after the selected device was signed');
		check(signed.phase === 'requested', 'could not initiate verification of an already signed sibling');
		await c.expect('incoming');
		await c.expect('cancelled', 'cancel');
		check(!(await b.expect('cancelled')).missingSelfSigning, 'misreported cancellation for signed siblings');
	});
	await page.close();

	const remote = await open(false);
	await remote.evaluate(async () => {
		const { a, b, check } = window;
		await a.expect('requested', 'request');
		await b.expect('incoming');
		await b.expect('cancelled', 'cancel');
		a.events[0].content.code = 'chat.rocket.missing_self_signing';
		check(!(await a.expect('cancelled')).missingSelfSigning, 'misreported another account as an incapable sibling');
	});
	await remote.close();
});

test('Interactive Matrix verification using Rust in Chromium', async (t) => {
	const open = await browser(t);
	for (const stage of ['idle', 'active QR', 'cancelled SAS', 'completed SAS', 'completed sibling SAS', 'failed delivery']) {
		await t.test(`logout immediately releases the Rust store after ${stage}`, async () => {
			const page = await open(stage === 'completed sibling SAS');
			await page.evaluate(async (stage) => {
				const { a, b, ready, compare, finish, check } = window;
				if (stage === 'idle') {
					await a.expect('idle');
				} else if (stage === 'failed delivery') {
					a.failDelivery = true;
					const failed = await a.step('request').then(
						() => false,
						(error) => error.message === 'interrupted send',
					);
					check(failed, 'expected interrupted verification delivery');
				} else {
					await ready(b, a);
					if (stage === 'active QR') {
						await b.expect('qr', 'show');
					} else {
						await compare(b, a);
						if (stage === 'cancelled SAS') {
							await a.expect('cancelled', 'cancel');
							await b.expect('cancelled');
						} else {
							await a.step('confirm');
							await b.step('confirm');
							await finish(b, false);
						}
					}
				}
				await a.logout();
				await b.logout();
			}, stage);
			await page.close();
		});
	}
	for (const self of [true, false]) {
		const pair = self ? 'pending sibling' : 'independently signed account';
		await t.test(`SAS with ${pair}`, async () => {
			const page = await open(self);
			await page.evaluate(async () => {
				const { a, b, ready, compare, finish, uploads, check } = window;
				await ready(b, a);
				await compare(b, a);
				await a.expect('waiting', 'confirm');
				check(!uploads.length, 'signature before peer confirmation');
				await b.step('confirm');
				await finish();
			});
			await page.close();
		});
		for (const first of self ? ['A', 'B'] : ['A']) {
			await t.test(`QR with ${pair} displayed by ${first}`, async () => {
				const page = await open(self);
				await page.evaluate(async (first) => {
					const { drawMatrixQr, readMatrixQr } = await import('/verification.js');
					const { a, b, ready, finish, uploads, check } = window;
					const display = first === 'A' ? a : b;
					const { peer: scanner } = display;
					await ready(display, scanner);
					const { qr } = await display.expect('qr', 'show');
					check(
						qr instanceof Uint8ClampedArray && Number.isInteger(Math.sqrt(qr.length)) && qr.includes(1) && qr.includes(0),
						'invalid QR buffer',
					);
					const canvas = document.createElement('canvas');
					drawMatrixQr(canvas, qr);
					const bytes = await readMatrixQr(await new Promise((resolve) => canvas.toBlob(resolve)));
					await scanner.expect('waiting', 'scan', bytes);
					await display.expect('scanned');
					check(!uploads.length, 'signature before QR confirmation');
					await display.step('confirm');
					await finish();
				}, first);
				await page.close();
			});
		}
	}
	await t.test('verification alone does not replenish a full one-time key pool', async () => {
		const page = await open(true);
		await page.evaluate(async () => {
			const { KeysUploadRequest } = await import('/verification.js');
			const { a, b, ready, check } = window;
			const needsKeys = async () =>
				(await b.machine.outgoingRequests()).some(
					(item) => item instanceof KeysUploadRequest && Object.keys(JSON.parse(item.body).one_time_keys ?? {}).length > 0,
				);
			check(!(await needsKeys()), 'expected a fully stocked device');
			await ready(a, b);
			check(!(await needsKeys()), 'verification reset the known one-time key count');
		});
		await page.close();
	});

	await t.test('verification does not consume queued recovery requests', async () => {
		const page = await open(true);
		await page.evaluate(async () => {
			const { a, b, ready, compare, finish, check } = window;
			await ready(a, b);
			await compare(a, b);
			await a.step('confirm');
			await b.step('confirm');
			await finish(b, false);
			await b.machine.requestMissingSecretsIfNeeded();
			const pending = async () => (await b.machine.outgoingRequests()).filter((r) => r.event_type === 'm.secret.request').map((r) => r.id);
			const original = await pending();
			check(original.length > 0, 'Rust did not enqueue recovery requests');
			await ready(b, a);
			await a.expect('cancelled', 'cancel');
			await b.expect('cancelled');
			const remaining = await pending();
			check(
				original.every((id) => remaining.includes(id)),
				'verification consumed recovery requests',
			);
		});
		await page.close();
	});
	await t.test('a QR from another transaction cannot confirm the current request', async () => {
		const page = await open(true);
		await page.evaluate(async () => {
			const { drawMatrixQr, readMatrixQr } = await import('/verification.js');
			const { a, b, ready, uploads, check } = window;
			await ready(a, b);
			const canvas = document.createElement('canvas');
			drawMatrixQr(canvas, (await a.expect('qr', 'show')).qr);
			const bytes = await readMatrixQr(await new Promise((resolve) => canvas.toBlob(resolve)));
			await a.expect('cancelled', 'cancel');
			await b.expect('cancelled');
			await ready(a, b);
			await a.expect('qr', 'show');
			const rejected = await b.step('scan', bytes).then(
				() => false,
				() => true,
			);
			check(rejected && !uploads.length, 'accepted a QR for a cancelled transaction');
			await a.expect('qr');
			await b.expect('cancelled', 'cancel');
		});
		await page.close();
	});
	await t.test('a changed master cancels old trust until a new comparison signs the replacement', async () => {
		const page = await open(false);
		await page.evaluate(async () => {
			const { a, b, ready, compare, finish, replace, uploads, check } = window;
			await ready(a, b);
			await compare(b, a);
			await b.step('confirm');
			await a.step('confirm');
			await finish(b, false);
			const c = await replace();
			await a.expect('cancelled');
			check(!uploads.length, 'silently approved replacement master');
			await ready(c, a);
			await compare(a, c);
			await c.step('confirm');
			await a.step('confirm');
			await finish(c);
		});
		await page.close();
	});
	await t.test('decimal-only SAS cancels without displaying or confirming a comparison', async () => {
		const page = await open(true);
		await page.evaluate(async () => {
			const { a, b, ready, uploads, check } = window;
			await ready(a, b);
			await a.expect('waiting', 'sas');
			await b.expect('waiting');
			const accept = a.events.find(({ type }) => type === 'm.key.verification.accept');
			accept.content.short_authentication_string = ['decimal'];
			await a.expect('waiting');
			await b.expect('sas');
			const flowId = a.displayed;
			const state = await a.expect('cancelled');
			check(!state.emoji && !state.mismatched && !state.expired, 'offered an unsupported comparison or reported a mismatch');
			check((await a.step('confirm', undefined, flowId)).phase === 'cancelled', 'confirmed a decimal-only comparison');
			check(
				b.events.length === 1 && b.events[0].type === 'm.key.verification.cancel' && b.events[0].content.code === 'm.unknown_method',
				'expected only an unsupported-method cancellation',
			);
			await b.expect('cancelled');
			check(!uploads.length, 'unsupported comparison signed a device');
		});
		await page.close();
	});
	await t.test('a previous sibling comparison cannot confirm or reject a new SAS', async () => {
		const page = await open(true);
		await page.evaluate(async () => {
			const { a, b, ready, compare, uploads, check } = window;
			await ready(a, b);
			await compare(a, b);
			const previous = a.displayed;
			await a.expect('cancelled', 'cancel');
			await b.expect('cancelled');
			await ready(a, b);
			await compare(a, b);
			check((await a.step('confirm', undefined, previous)).phase === 'sas', 'confirmed a replacement comparison');
			check((await a.step('cancel', undefined, previous)).phase === 'sas', 'cancelled a replacement comparison');
			check(previous && a.displayed !== previous && !uploads.length, 'reused comparison or uploaded a signature');
		});
		await page.close();
	});
	await t.test('expired comparisons cannot sign a pending device', async () => {
		const page = await open(true);
		await page.clock.install();
		await page.evaluate(async () => {
			const { a, b, ready, compare } = window;
			await ready(a, b);
			await compare(a, b);
		});
		await page.clock.fastForward(11 * 60_000);
		await page.evaluate(async () => {
			const { a, b, uploads, check } = window;
			await a.expect('cancelled', 'confirm');
			await b.expect('cancelled');
			check(!uploads.length, 'expired comparison signed a device');
		});
		await page.close();
	});
	await t.test('reject, mismatch, stale request and revoked device never approve', async () => {
		const page = await open(true);
		await page.evaluate(async () => {
			const { a, b, ready, compare, uploads, devices, check } = window;
			await a.expect('requested', 'request');
			await b.expect('incoming');
			await b.expect('cancelled', 'cancel');
			await a.expect('cancelled');
			await ready(a, b);
			await compare(a, b);
			check((await b.expect('cancelled', 'mismatch')).mismatched, 'lost the local mismatch');
			check((await b.expect('cancelled')).mismatched, 'lost the mismatch on refresh');
			check((await a.expect('cancelled')).mismatched, 'lost the remote mismatch');
			await a.expect('requested', 'request');
			b.events.find(({ type }) => type === 'm.key.verification.request').content.timestamp -= 11 * 60_000;
			await b.expect('cancelled');
			delete devices.get(a.user).B;
			await a.expect('cancelled');
			check(!uploads.length, 'cancelled verification signed a device');
		});
		await page.close();
	});
});
