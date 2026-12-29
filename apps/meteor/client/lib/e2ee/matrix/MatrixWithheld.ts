import { MEGOLM_ALGORITHM } from '../../../../lib/isMatrixEncryptedMessage';
import type { MegolmEvent } from './MatrixReplay';

const codes = {
	'm.blacklisted': 'blocked',
	'm.unauthorised': 'denied',
	'm.unavailable': 'unavailable',
	'm.unverified': 'unverified',
} as const;

type Json = Record<string, unknown>;
type Notice = { code: keyof typeof codes; received: number; device: string };
export type MissingKeyReason = (typeof codes)[keyof typeof codes] | 'delayed' | 'history' | 'recovery' | 'before-reset' | 'not-backed-up';

const lifetime = 7 * 24 * 60 * 60 * 1000;
const current = (received: number) => received > Date.now() - lifetime && received <= Date.now() + 300_000;
const publicKey = /^[a-zA-Z0-9+/]{43}=?$/;
const scope = (sender: string, room: string, session: string, curve: string) => JSON.stringify([sender, room, session, curve]);

// A server advisory is not an authenticated key. It may explain a missing session but never affect Rust's key or trust state.
export class MatrixWithheld {
	private readonly key: string;

	private readonly notices: Map<string, Notice>;

	constructor(store: string) {
		this.key = `${store}:withheld`;
		const saved = localStorage.getItem(this.key);
		try {
			this.notices = new Map(saved ? JSON.parse(saved) : []);
		} catch (error) {
			if (!(error instanceof SyntaxError || error instanceof TypeError)) throw error;
			this.notices = new Map();
			localStorage.removeItem(this.key);
		}
	}

	clear() {
		this.notices.clear();
		localStorage.removeItem(this.key);
	}

	private remember({ sender, content, received_at: received }: Json) {
		if (typeof sender !== 'string' || typeof received !== 'number' || !current(received) || !content || typeof content !== 'object') return;
		const { code, algorithm, room_id, session_id, sender_key, from_device } = content as Json;
		if (
			algorithm !== MEGOLM_ALGORITHM ||
			typeof code !== 'string' ||
			!Object.hasOwn(codes, code) ||
			typeof room_id !== 'string' ||
			!room_id.startsWith('!') ||
			typeof session_id !== 'string' ||
			!publicKey.test(session_id) ||
			typeof sender_key !== 'string' ||
			!publicKey.test(sender_key) ||
			typeof from_device !== 'string' ||
			!from_device ||
			from_device === '*'
		)
			return;
		const id = scope(sender, room_id, session_id, sender_key);
		if ((this.notices.get(id)?.received ?? 0) > received) return;
		this.notices.delete(id);
		this.notices.set(id, { code: code as Notice['code'], device: from_device, received });
	}

	consume(events: Json[]) {
		if (!events.some(({ type }) => type === 'm.room_key.withheld')) return events;
		const remaining = [];
		for (const event of events) {
			if (event.type === 'm.room_key.withheld') this.remember(event);
			else remaining.push(event);
		}
		for (const [id, notice] of this.notices) {
			if (!current(notice.received) || this.notices.size > 256) this.notices.delete(id);
		}
		try {
			localStorage.setItem(this.key, JSON.stringify([...this.notices]));
		} catch (error) {
			// Losing advisory history is preferable to blocking delivery of real keys.
			if (!(error instanceof DOMException && error.name === 'QuotaExceededError')) throw error;
		}
		return remaining;
	}

	reason(room: string, { sender, content: { sender_key, session_id, device_id } }: MegolmEvent) {
		if (typeof sender_key !== 'string') return;
		const notice = this.notices.get(scope(sender, room, session_id, sender_key));
		if (notice && current(notice.received) && (device_id === undefined || device_id === notice.device)) return codes[notice.code];
	}
}
