const encoder = new TextEncoder();
const digest = (fields: (string | number)[]) => crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(fields)));

// Rust authenticates the Megolm v3 message but does not expose its uint32 ratchet index in WASM.
function messageIndex(ciphertext: string): number {
	const header = atob(ciphertext.slice(0, 12));
	if (header.charCodeAt(0) !== 3 || header.charCodeAt(1) !== 8) throw new Error('Unsupported Matrix message header');
	let index = 0;
	for (let offset = 2; offset < 7; offset++) {
		const byte = header.charCodeAt(offset);
		index += (byte & 127) * 128 ** (offset - 2);
		if (byte < 128) {
			if (index <= 0xffffffff && header.charCodeAt(offset + 1) === 18) return index;
			break;
		}
	}
	throw new Error('Invalid Matrix message index');
}

export type MegolmEvent = {
	sender: string;
	event_id: string;
	origin_server_ts: number;
	content: { session_id: string; ciphertext: string; sender_key?: unknown; device_id?: unknown };
};

// Observations belong to the receiving account, not to an expiring login or a particular copy of a room key.
export async function observeMegolmEvent(
	user: string,
	room: string,
	event: MegolmEvent,
	fingerprint: string,
	replacement?: string,
	replyTo?: string,
): Promise<void> {
	const {
		sender,
		event_id,
		origin_server_ts,
		content: { session_id, ciphertext },
	} = event;
	const identity = [sender, fingerprint, event_id, origin_server_ts, ciphertext];
	// Element may put the target only on the envelope. Pin it without changing historical bindings for ordinary messages.
	if (replacement !== undefined) identity.push(replacement);
	const [slot, message, reply] = await Promise.all([
		digest([user, room, session_id, messageIndex(ciphertext)]),
		digest(identity),
		replyTo === undefined ? undefined : digest([replyTo]),
	]);
	const { promise, resolve, reject } = Promise.withResolvers<void>();
	const open = indexedDB.open('rc-matrix-replay', 1);
	open.onupgradeneeded = () => open.result.createObjectStore('events');
	open.onerror = () => reject(new Error('Cannot open Matrix replay store', { cause: open.error }));
	open.onsuccess = () => {
		const db = open.result;
		const tx = db.transaction('events', 'readwrite', { durability: 'strict' });
		const events = tx.objectStore('events');
		const pin = (key: IDBValidKey, binding: ArrayBuffer | number) => {
			const prior = events.get(key);
			prior.onsuccess = () => {
				if (prior.result === undefined) events.add(binding, key);
				else if (indexedDB.cmp(prior.result, binding) !== 0) tx.abort();
			};
		};
		pin(slot, message);
		// Older tabs must still recognize the original binding. Pin the presence or absence of a quote separately.
		pin(['reply', slot], reply ?? 0);
		tx.oncomplete = () => resolve();
		tx.onabort = () => reject(new Error(tx.error ? 'Cannot persist Matrix replay check' : 'Matrix replay detected', { cause: tx.error }));
		db.close();
	};
	return promise;
}
