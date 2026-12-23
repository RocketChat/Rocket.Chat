import assert from 'node:assert/strict';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

function verifySignature(signed, user, keyId, publicKey) {
	const { signatures, unsigned, ...message } = signed;
	const canonical = JSON.stringify(message, (_, value) => {
		if (!value || Array.isArray(value) || typeof value !== 'object') return value;
		return Object.fromEntries(
			Object.keys(value)
				.sort()
				.map((key) => [key, value[key]]),
		);
	});
	const key = createPublicKey({ format: 'jwk', key: { kty: 'OKP', crv: 'Ed25519', x: publicKey } });
	assert(verify(null, Buffer.from(canonical), key, Buffer.from(signatures[user][keyId], 'base64')), 'invalid Ed25519 signature');
}

function snapshot({ accountData, backup }) {
	return { accountData, backup, sessions: new Map(), revision: 0 };
}

function totals({ sessions, revision }) {
	return { count: sessions.size, etag: String(revision) };
}

function digest({ sessions }) {
	const pairs = Array.from(sessions.values(), ({ room, id }) => [room, id]);
	pairs.sort(([a, b], [c, d]) => {
		if (a !== c) return a < c ? -1 : 1;
		if (b === d) return 0;
		return b < d ? -1 : 1;
	});
	return createHash('sha256').update(JSON.stringify(pairs)).digest('hex');
}

function storeKeys(store, rooms) {
	for (const [room, { sessions }] of Object.entries(rooms)) {
		for (const [session, data] of Object.entries(sessions)) {
			const id = session.replace(/=$/, '');
			const key = JSON.stringify([room, id]);
			const old = store.sessions.get(key)?.data;
			if (old) {
				const { is_verified, first_message_index, forwarded_count } = data;
				if (is_verified < old.is_verified || first_message_index > old.first_message_index || forwarded_count > old.forwarded_count)
					continue;
				if (is_verified === old.is_verified && first_message_index === old.first_message_index && forwarded_count === old.forwarded_count)
					continue;
			}
			store.sessions.set(key, { room, id, data });
			store.revision++;
		}
	}
	return totals(store);
}

function page({ sessions }, after = '0') {
	const rooms = {};
	const offset = Number(after);
	assert(Number.isSafeInteger(offset) && offset >= 0 && (!offset || offset < sessions.size), 'invalid restore cursor');
	let index = 0;
	for (const { room, id, data } of sessions.values()) {
		if (index < offset) {
			index++;
			continue;
		}
		if (index === offset + 100) return { rooms, next: String(index) };
		rooms[room] ??= { sessions: {} };
		rooms[room].sessions[id] = data;
		index++;
	}
	return { rooms };
}

export function offlineMailbox() {
	let current;
	const events = [];
	return {
		get current() {
			return current;
		},
		events,
		request(op, body, version) {
			if (op === 'getDehydratedDevice') {
				return current ? { device_id: current.device_id, device_data: current.device_data } : {};
			}
			if (op === 'dehydratedEvents') {
				assert(body.device_id === current.device_id);
				const cursor = Number(body.next_batch ?? 0);
				assert(cursor <= events.length);
				const page = events.slice(cursor, cursor + 1);
				return { events: page, next_batch: String(cursor + page.length) };
			}
			if (op !== 'putDehydratedDevice') throw new Error('Unexpected offline operation');
			assert(version && body.backup_version === version);
			assert(body.previous_device_id === (current?.device_id ?? null));
			assert(body.next_batch === (current ? String(events.length) : undefined), 'Stale Matrix dehydrated device');
			assert(body.device_data.algorithm === 'org.matrix.msc3814.v2' && body.device_keys.dehydrated);
			const { user_id, keys } = body.device_keys;
			const signer = `ed25519:${body.device_id}`;
			verifySignature(body.device_keys, user_id, signer, keys[signer]);
			current = body;
			events.length = 0;
			return { device_id: current.device_id };
		},
	};
}

// Only the key directory, vault and delivery queue are local. Both ends run the shipped Rust crypto in Chromium.
export function directory({ failFirstSend = true } = {}) {
	const devices = new Map();
	const changes = new Set();
	const vault = new Map();
	const controls = new Map();
	let serial = 0;
	let delayed = true;
	let claims = 0;
	let deliveries = 0;
	let failedShare;
	let retriedShare = !failFirstSend;
	let replaced = false;

	const primary = (user) => devices.get(user)?.values().next().value;
	const status = (user, device) => devices.get(user)?.get(device)?.status ?? 'unknown';

	function query(users, requester, includePending = false) {
		const device_keys = {};
		const master_keys = {};
		const self_signing_keys = {};
		const user_signing_keys = {};
		for (const name of users) {
			const root = primary(name);
			if (!root) continue;
			device_keys[name] = {};
			for (const peer of devices.get(name).values()) {
				if (peer.status === 'active' || (includePending && peer.status === 'pending')) {
					device_keys[name][peer.device] = structuredClone(peer.identity);
				}
			}
			if (root.master) {
				master_keys[name] = structuredClone(root.master);
				self_signing_keys[name] = structuredClone(root.selfSigning);
				if (name === requester) user_signing_keys[name] = structuredClone(root.userSigning);
			}
		}
		return { device_keys, master_keys, self_signing_keys, user_signing_keys, failures: {} };
	}

	function backupRequest(live, op, body) {
		assert.equal(body.version, live.backup.version);
		if (op === 'backupStatus') return { version: body.version, ...totals(live), digest: digest(live) };
		if (op === 'backupKeys') return storeKeys(live, body.rooms);
		if (op === 'restoreKeys') return page(live, body.after);
		const session = live.sessions.get(JSON.stringify([body.roomId, body.sessionId]))?.data;
		return { rooms: session ? { [body.roomId]: { sessions: { [body.sessionId]: session } } } : {} };
	}

	function accountRequest(user, device, entry, op, body) {
		const account = vault.get(user);
		const live = account?.live;
		switch (op) {
			case 'devices': {
				const primaryDeviceId = primary(user).status === 'active' ? primary(user).device : undefined;
				const listed = [...devices.get(user).values()].filter((item) => item.status !== 'revoked');
				return {
					userId: user,
					currentDeviceId: device,
					primaryDeviceId,
					devices: listed.map(({ device: deviceId, identity, status }) => ({
						deviceId,
						fingerprint: identity.keys[`ed25519:${deviceId}`],
						status,
					})),
					keys: query([user], user, true),
					recoveryEnabled: vault.has(user),
					backupVersion: live?.backup.version,
				};
			}
			case 'getRecovery':
				return live ? { accountData: live.accountData, backup: live.backup } : {};
			case 'setupRecovery':
				assert.equal(entry.status, 'active');
				assert(!account);
				vault.set(user, { live: snapshot(body), stages: new Map(), offline: offlineMailbox() });
				return {};
			case 'getDehydratedDevice':
			case 'dehydratedEvents':
			case 'putDehydratedDevice':
				assert.equal(entry.status, 'active');
				return account.offline.request(op, body, live.backup.version);
			case 'beginRotation': {
				assert.equal(entry.status, 'active');
				assert.equal(body.previousVersion, live.backup.version);
				assert.equal(body.previousEtag, totals(live).etag);
				const { version, auth_data: auth } = body.backup;
				assert.notEqual(version, body.previousVersion);
				const [[masterId, master]] = Object.entries(primary(user).master.keys);
				verifySignature(auth, user, masterId, master);
				verifySignature(auth, user, `ed25519:${device}`, entry.identity.keys[`ed25519:${device}`]);
				const existing = account.stages.get(version);
				if (existing) {
					assert.equal(existing.device, device);
					assert(isDeepStrictEqual(existing.begin, body), 'changed rotation during retry');
				} else {
					account.stages.set(version, { device, begin: body, store: snapshot(body) });
				}
				return { version };
			}
			case 'stageKeys':
			case 'readStage':
			case 'cancelRotation':
			case 'commitRotation': {
				assert.equal(entry.status, 'active');
				const { version } = body;
				const stage = account.stages.get(version);
				if (op === 'cancelRotation') {
					if (stage) assert.equal(stage.device, device);
					account.stages.delete(version);
					return {};
				}
				if (op === 'commitRotation' && live.backup.version === version) {
					assert(isDeepStrictEqual(account.receipt, { device, body }), 'changed commit during retry');
					return { version };
				}
				assert(stage, 'unknown rotation');
				assert.equal(stage.device, device);
				assert.equal(stage.begin.previousVersion, live.backup.version);
				assert.equal(stage.begin.previousEtag, totals(live).etag);
				const { store } = stage;
				if (op === 'stageKeys') return storeKeys(store, body.rooms);
				if (op === 'readStage') return { ...page(store, body.after), ...totals(store) };
				const { dehydrated_device, ...receipt } = body;
				assert.deepEqual(receipt, { version, ...totals(store) });
				if (store.accountData['org.matrix.msc3814']) account.offline.request('putDehydratedDevice', dehydrated_device, live.backup.version);
				for (const [key, { data }] of live.sessions) {
					assert(store.sessions.get(key)?.data.first_message_index <= data.first_message_index, 'missing staged history');
				}
				account.live = store;
				account.receipt = { device, body };
				account.stages.clear();
				return { version };
			}
			case 'backupStatus':
			case 'backupKeys':
			case 'restoreKeys':
			case 'restoreSession':
				assert.equal(entry.status, 'active');
				return backupRequest(live, op, body);
		}
	}

	function controlRequest(user, device, entry, op, body) {
		switch (op) {
			case 'controlSend': {
				assert(
					body.type.startsWith('m.key.verification.') || ['m.room.encrypted', 'm.secret.request', 'm.room_key_request'].includes(body.type),
				);
				for (const [peer, targets] of Object.entries(body.messages)) {
					for (const [id, content] of Object.entries(targets)) {
						assert(['active', 'pending'].includes(status(peer, id)));
						assert(!content.session_key && (!content.secret || content.method === 'm.reciprocate.v1'));
						if (!body.type.startsWith('m.key.verification.')) {
							assert.equal(peer, user);
							assert.equal(status(peer, id), 'active');
							assert.equal(entry.status, 'active');
						}
						controls.set(String(++serial), { peer, id, event: { sender: user, type: body.type, content } });
					}
				}
				return {};
			}
			case 'controlSync': {
				const batch = [...controls].filter(([, m]) => m.peer === user && m.id === device && m.event.sender === body.peer);
				return { events: batch.map(([, m]) => m.event), ids: batch.map(([id]) => id) };
			}
			case 'controlAck':
				for (const id of body.ids) {
					assert.equal(controls.get(id).id, device);
					controls.delete(id);
				}
				return {};
			case 'trustQuery':
				return query([body.peer], user);
			case 'trustSign': {
				const [peer] = Object.keys(body.signatures);
				const signed = Object.values(body.signatures[peer])[0];
				const [id] = Object.keys(primary(user).userSigning.keys);
				verifySignature(signed, user, id, primary(user).userSigning.keys[id]);
				primary(peer).master.signatures[user] = signed.signatures[user];
				return { failures: {} };
			}
			case 'revoke': {
				assert.equal(entry.status, 'active');
				assert.notEqual(body.deviceId, device);
				const target = devices.get(user).get(body.deviceId);
				target.status = 'revoked';
				target.keys = {};
				target.inbox = [];
				changes.add(user);
				return {};
			}
		}
	}

	function identityRequest(user, device, entry, op, body) {
		switch (op) {
			case 'resetIdentity': {
				assert.equal(body.previousMaster, Object.values(primary(user).master.keys)[0]);
				assert.notEqual(Object.values(body.signing.master_key.keys)[0], body.previousMaster);
				for (const item of devices.get(user).values()) {
					if (item === entry) continue;
					item.status = 'revoked';
					item.keys = {};
					item.inbox = [];
				}
				devices.set(user, new Map([[device, entry], ...devices.get(user)]));
				entry.signed = false;
				entry.master = false;
				entry.since = 0;
				entry.inbox = [];
				entry.status = 'active';
				vault.delete(user);
				for (const [id, message] of controls) {
					if (message.peer === user || message.event.sender === user) controls.delete(id);
				}
				identityRequest(user, device, entry, 'signing', body.signing);
				return identityRequest(user, device, entry, 'signatures', body.signatures);
			}
			case 'upload': {
				if (body.device_keys) {
					assert.equal(body.device_keys.user_id, user);
					assert.equal(body.device_keys.device_id, device);
					assert(!entry, 'device identity re-created');
					if (!devices.has(user)) devices.set(user, new Map());
					const status = primary(user) ? 'pending' : 'active';
					devices.get(user).set(device, { device, status, identity: body.device_keys, keys: {}, inbox: [] });
					changes.add(user);
				}
				const owner = devices.get(user).get(device);
				Object.assign(owner.keys, body.one_time_keys);
				if (Object.keys(body.fallback_keys ?? {}).length) owner.fallback = true;
				return { one_time_key_counts: { signed_curve25519: Object.keys(owner.keys).length } };
			}
			case 'signing': {
				const { master_key: master, self_signing_key: selfSigning, user_signing_key: userSigning } = body;
				assert(entry && entry === primary(user) && !entry.signed, 'unexpected identity bootstrap');
				assert(Object.keys(body).every((field) => ['master_key', 'self_signing_key', 'user_signing_key'].includes(field)));
				for (const item of Object.values(body)) {
					assert(Object.keys(item).every((field) => ['keys', 'usage', 'signatures', 'user_id'].includes(field)));
					assert.equal(item.user_id, user);
					assert(Object.keys(item.keys).every((id) => id === `ed25519:${item.keys[id]}`));
				}
				const [masterId] = Object.keys(master.keys);
				if (entry.master) assert(entry.master.keys[masterId], 'changed signing key during retry');
				verifySignature(master, user, `ed25519:${device}`, entry.identity.keys[`ed25519:${device}`]);
				verifySignature(selfSigning, user, masterId, master.keys[masterId]);
				verifySignature(userSigning, user, masterId, master.keys[masterId]);
				entry.userSigning = userSigning;
				entry.master = master;
				entry.selfSigning = selfSigning;
				return {};
			}
			case 'recover':
			case 'signatures': {
				if (op === 'signatures' && body.signing) {
					assert.deepEqual(Object.keys(body.signatures[user]), [device]);
					identityRequest(user, device, entry, 'signing', body.signing);
					return identityRequest(user, device, entry, 'signatures', body.signatures);
				}
				const [id] = Object.keys(body[user]);
				if (op === 'recover') assert.equal(id, device);
				else assert.equal(entry.status, 'active');
				const { selfSigning } = primary(user);
				const [signingId] = Object.keys(selfSigning.keys);
				const target = devices.get(user).get(id);
				assert.notEqual(target.status, 'revoked');
				const signed = body[user][id];
				verifySignature(signed, user, signingId, selfSigning.keys[signingId]);
				Object.assign(target.identity.signatures[user], signed.signatures[user]);
				verifySignature(target.identity, user, signingId, selfSigning.keys[signingId]);
				verifySignature(target.identity, user, `ed25519:${id}`, target.identity.keys[`ed25519:${id}`]);
				target.signed = true;
				target.status = 'active';
				changes.add(user);
				return { failures: {} };
			}
		}
	}

	function recipient(user, device) {
		const offline = vault.get(user)?.offline;
		if (offline?.current?.device_id === device) return { keys: offline.current.one_time_keys, inbox: offline.events };
		assert.equal(status(user, device), 'active', 'delivery to unapproved device');
		return devices.get(user).get(device);
	}

	function roomRequest(user, device, entry, op, body) {
		switch (op) {
			case 'sync': {
				assert.notEqual(entry?.status, 'pending', 'Matrix device pending');
				const offset = Number(body.since ?? 0);
				assert.equal(offset, entry?.since ?? 0, 'lost the persisted sync cursor');
				const batch = delayed ? [] : (entry?.inbox.slice(offset) ?? []);
				if (entry) entry.since = offset + batch.length;
				const changed = [...changes];
				changes.clear();
				return {
					next_batch: String(offset + batch.length),
					limited: false,
					tracked_users: [...devices.keys()],
					to_device: { events: batch },
					device_lists: { changed, left: [] },
					device_one_time_keys_count: { signed_curve25519: Object.keys(entry?.keys ?? {}).length },
					device_unused_fallback_key_types: entry?.fallback ? ['signed_curve25519'] : [],
				};
			}
			case 'query': {
				const result = query(Object.keys(body.device_keys), user);
				for (const [name, keys] of Object.entries(result.device_keys)) {
					const current = vault.get(name)?.offline.current;
					if (current) keys[current.device_id] = current.device_keys;
				}
				if (replaced) {
					for (const [name, keys] of Object.entries(result.device_keys)) {
						if (name === user) continue;
						for (const [id, identity] of Object.entries(keys)) {
							identity.keys[`ed25519:${id}`] = entry.identity.keys[`ed25519:${device}`];
						}
					}
				}
				return result;
			}
			case 'claim': {
				const result = {};
				for (const [name, wanted] of Object.entries(body.one_time_keys)) {
					result[name] = {};
					for (const [target, algorithm] of Object.entries(wanted)) {
						assert.equal(algorithm, 'signed_curve25519');
						const peer = recipient(name, target);
						const [id, key] = Object.entries(peer.keys)[0];
						assert(key.signatures[name][`ed25519:${target}`]);
						result[name][target] = { [id]: key };
						delete peer.keys[id];
						claims++;
					}
				}
				return { one_time_keys: result, failures: {} };
			}
			case 'send': {
				assert.equal(body.type, 'm.room.encrypted');
				assert(body.txnId);
				if (failFirstSend && !failedShare) {
					failedShare = JSON.stringify(body);
					throw new Error('Temporary delivery failure');
				}
				if (!retriedShare) {
					assert(JSON.stringify(body) === failedShare, 'retry changed the encrypted transaction');
					retriedShare = true;
				}
				for (const [name, messages] of Object.entries(body.messages)) {
					for (const [target, content] of Object.entries(messages)) {
						assert.equal(content.algorithm, 'm.olm.v1.curve25519-aes-sha2');
						assert(content.ciphertext);
						recipient(name, target).inbox.push({ type: body.type, sender: user, content });
						deliveries++;
					}
				}
				return {};
			}
			default:
				throw new Error(`Unexpected operation ${op}`);
		}
	}

	function request(user, device, op, body) {
		assert(!JSON.stringify(body).includes('private-text-'), 'plaintext reached device transport');
		const entry = devices.get(user)?.get(device);
		assert.notEqual(entry?.status, 'revoked', 'Matrix device revoked');
		return (
			accountRequest(user, device, entry, op, body) ??
			controlRequest(user, device, entry, op, body) ??
			identityRequest(user, device, entry, op, body) ??
			roomRequest(user, device, entry, op, body)
		);
	}

	return {
		request,
		status,
		signOut(user, device) {
			devices.get(user).get(device).status = 'revoked';
			changes.add(user);
		},
		assertSigned() {
			for (const account of devices.values()) {
				assert(
					[...account.values()].every(({ signed }) => signed),
					'missing self-signed public device',
				);
			}
		},
		release() {
			assert(claims, 'no signed one-time key claim');
			assert(retriedShare, 'unacknowledged Olm share was not retried');
			assert(deliveries, 'no encrypted delivery');
			for (const account of devices.values()) {
				assert(
					[...account.values()].every(({ fallback }) => fallback),
					'missing fallback key',
				);
			}
			delayed = false;
		},
		replaceIdentity() {
			replaced = true;
			for (const name of devices.keys()) changes.add(name);
		},
	};
}
