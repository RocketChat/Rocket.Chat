import type { MatrixMessage } from './MatrixFailures.js';

const MAX_IN_FLIGHT = 4;
const MAX_INACTIVE = 100;

type Load = (rid: string, eventId: string) => Promise<MatrixMessage | null>;
type Decrypt = (original: MatrixMessage) => Promise<MatrixMessage>;
type Listener = () => void;
type Entry = {
	rid: string;
	eventId: string;
	listeners: Set<Listener>;
	message?: MatrixMessage;
	loading?: boolean;
	deleted?: Set<string>;
};

const key = (rid: string, eventId: string) => JSON.stringify([rid, eventId]);
let active: QuoteCache | undefined;

// Keep previews separate from paged history: an old quote must never extend the room's loaded range.
class QuoteCache {
	readonly entries = new Map<string, Entry>();

	private readonly inactive = new Set<Entry>();

	private readonly queue = new Set<Entry>();

	private running = 0;

	constructor(
		private readonly load: Load,
		private readonly decrypt: Decrypt,
		private readonly wake: Listener,
	) {}

	subscribe(rid: string, eventId: string, notify: Listener) {
		const id = key(rid, eventId);
		let entry = this.entries.get(id);
		if (!entry) {
			entry = { rid, eventId, listeners: new Set() };
			this.entries.set(id, entry);
			this.queue.add(entry);
		} else if (this.inactive.delete(entry) && entry.message?.e2e === 'pending') {
			this.queue.add(entry);
		}
		const { listeners } = entry;
		listeners.add(notify);
		this.drain();
		return () => {
			listeners.delete(notify);
			const current = this.entries.get(id);
			if (listeners.size || current?.listeners !== listeners) return;
			if (this.queue.has(current) || (!current.loading && !current.message)) {
				this.remove(current);
				return;
			}
			this.inactive.add(current);
			if (this.inactive.size > MAX_INACTIVE) {
				const [oldest] = this.inactive;
				this.remove(oldest);
			}
		};
	}

	remove(entry: Entry, reload = false) {
		const { rid, eventId, listeners } = entry;
		const id = key(rid, eventId);
		this.inactive.delete(entry);
		this.queue.delete(entry);
		this.entries.delete(id);
		if (reload && listeners.size) {
			const next = { rid, eventId, listeners };
			this.entries.set(id, next);
			this.queue.add(next);
		}
		for (const notify of listeners) notify();
	}

	private async resolve(entry: Entry) {
		const { rid, eventId } = entry;
		const id = key(rid, eventId);
		const original = entry.message ?? (await this.load(rid, eventId));
		if (!original || this.entries.get(id) !== entry || entry.deleted?.has(original._id)) return;
		const result = await this.decrypt(original);
		if (this.entries.get(id) !== entry || entry.deleted?.has(original._id)) return;
		const first = !entry.message;
		if (!first && result.e2e === 'pending') return;
		entry.message = result;
		if (first && result.e2e === 'pending') this.wake();
		for (const notify of entry.listeners) notify();
	}

	drain() {
		for (const entry of this.queue) {
			if (this.running >= MAX_IN_FLIGHT) break;
			this.queue.delete(entry);
			this.running++;
			entry.loading = true;
			void this.resolve(entry)
				.catch(() => {
					// An inaccessible original must not prevent the reply itself from rendering.
					entry.message = undefined;
				})
				.finally(() => {
					entry.loading = false;
					entry.deleted = undefined;
					this.running--;
					this.drain();
				});
		}
	}

	get pending() {
		for (const entry of this.entries.values()) {
			if (entry.listeners.size && entry.message?.e2e === 'pending') return true;
		}
		return false;
	}

	retry() {
		for (const entry of this.entries.values()) {
			if (entry.listeners.size && !entry.loading && entry.message?.e2e === 'pending') this.queue.add(entry);
		}
		this.drain();
	}

	close() {
		if (active === this) active = undefined;
		for (const entry of this.entries.values()) this.remove(entry);
	}
}

export function startMatrixQuoteCache(load: Load, decrypt: Decrypt, wake: Listener) {
	active?.close();
	active = new QuoteCache(load, decrypt, wake);
	return active;
}

export function subscribeMatrixQuote(rid: string, eventId: string, notify: Listener) {
	return active?.subscribe(rid, eventId, notify) ?? (() => undefined);
}

export const getMatrixQuote = (rid: string, eventId: string) => active?.entries.get(key(rid, eventId))?.message;

export function invalidateMatrixQuote(rid: string, eventId: string) {
	const entry = active?.entries.get(key(rid, eventId));
	if (entry) active?.remove(entry);
}

export function deleteMatrixQuote(rid: string, mid: string) {
	if (!active) return;
	for (const entry of active.entries.values()) {
		if (entry.rid !== rid) continue;
		if (entry.message?._id === mid) active.remove(entry);
		// A deletion can precede the response mapping a Matrix event to its Rocket.Chat message ID.
		else if (entry.loading && !entry.message) (entry.deleted ??= new Set()).add(mid);
	}
}

export function clearMatrixQuotes(rid?: string) {
	if (!active) return;
	for (const entry of active.entries.values()) {
		if (!rid || entry.rid === rid) active.remove(entry);
	}
}

export function refreshMatrixQuotes(rid?: string, eventId?: string) {
	if (!active?.entries.size) return;
	for (const entry of Array.from(active.entries.values())) {
		if ((!rid || entry.rid === rid) && (!eventId || entry.eventId === eventId)) active.remove(entry, true);
	}
	active.drain();
}
