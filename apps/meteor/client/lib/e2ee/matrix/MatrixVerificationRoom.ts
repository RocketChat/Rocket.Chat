const requestType = 'm.key.verification.request';
const followUp = /^m\.key\.verification\.(ready|start|accept|key|mac|done|cancel)$/;
export const verificationTimeout = 10 * 60_000;

type Json = Record<string, unknown>;

export type VerificationRoom = {
	roomId: string;
	peers: string[];
	audience: string;
	encryption: { algorithm: string; rotation_period_ms?: number; rotation_period_msgs?: number };
};

export type RoomTransport = {
	roomId: string;
	changeKey: string;
	events: RoomEvent[];
	send: (type: string, content: Json, master: string, signing: string, timeline: boolean) => Promise<string>;
};

type RoomEvent = {
	sender: string;
	event_id: string;
	origin_server_ts: number;
	type: string;
	content: Json;
};

export type RoomControl = { event: RoomEvent; flowId: string; deviceId?: string; timeline: boolean };

type Envelope = RoomControl & { roomId: string; fingerprint?: string };

export function isVerification(type: unknown, content?: Json): type is string {
	return type === 'm.room.message' ? content?.msgtype === requestType : typeof type === 'string' && followUp.test(type);
}

export function verificationReference(content: Json) {
	const ref = content['m.relates_to'] as Json | undefined;
	if (ref?.rel_type === 'm.reference' && typeof ref.event_id === 'string' && ref.event_id.startsWith('$')) return ref.event_id;
}

// Events can decrypt before the person opens the panel, or several times as history is read.
export class MatrixVerificationRoom {
	private readonly events = new Map<string, Envelope>();

	private readonly seen = new Set<string>();

	private readonly answered: Map<string, number>;

	constructor(private readonly journal: string) {
		this.answered = new Map(JSON.parse(localStorage.getItem(journal) ?? '[]'));
	}

	receive(roomId: string, deviceId: string | undefined, fingerprint: string, user: string, event: RoomEvent): boolean {
		return this.queue(roomId, user, event, deviceId, fingerprint);
	}

	// Signed timeline events identify the sender account, not a Megolm device. Rust authenticates the comparison.
	receiveTimeline(room: RoomTransport, peer: string, user: string, targets: ReadonlyMap<string, unknown>): void {
		for (const event of room.events) {
			const { content, type, sender, event_id: id, origin_server_ts: ts } = event;
			if (sender !== peer || !id.startsWith('$') || !Number.isSafeInteger(ts) || !isVerification(type, content)) continue;
			const device = content.from_device;
			if (device !== undefined && (typeof device !== 'string' || !targets.has(device))) continue;
			if ((type === 'm.key.verification.ready' || type === 'm.key.verification.start') && !device) continue;
			if (
				(type === 'm.room.message' || type === 'm.key.verification.ready') &&
				(!Array.isArray(content.methods) || !content.methods.includes('m.sas.v1'))
			)
				continue;
			if (type === 'm.key.verification.start' && content.method !== 'm.sas.v1') continue;
			this.queue(room.roomId, user, event, device);
		}
	}

	private queue(roomId: string, user: string, event: RoomEvent, deviceId?: string, fingerprint?: string): boolean {
		const { type, content, event_id: id, origin_server_ts: ts } = event;
		const age = Date.now() - ts;
		if (age >= verificationTimeout || age < -300_000 || this.seen.has(id) || 'transaction_id' in content) return false;
		const request = type === 'm.room.message';
		if (request && (content.to !== user || typeof content.from_device !== 'string')) return false;
		const flowId = request ? id : verificationReference(content);
		if (!flowId) return false;
		this.seen.add(id);
		for (const key of this.seen) {
			if (this.seen.size <= 256) break;
			this.seen.delete(key);
		}
		this.events.set(id, { roomId, deviceId, fingerprint, event, flowId, timeline: fingerprint === undefined });
		for (const key of this.events.keys()) {
			if (this.events.size <= 64) break;
			this.events.delete(key);
		}
		return true;
	}

	// An unanswered request is recoverable from history until someone acts on it.
	answer(flowId: string, expires: number): void {
		if (this.answered.has(flowId)) return;
		const now = Date.now();
		for (const [id, until] of this.answered) {
			if (this.answered.size >= 256 || now >= until) this.answered.delete(id);
		}
		this.answered.set(flowId, expires);
		localStorage.setItem(this.journal, JSON.stringify([...this.answered]));
	}

	take(
		roomId: string,
		peer: string,
		devices: Map<string, string>,
		current: string | undefined,
		unbound: boolean,
		crossing?: 'keep' | 'yield',
	) {
		const awaitingReady = unbound ? current : undefined;
		const batch: RoomControl[] = [];
		const starts: RoomControl[] = [];
		for (const [id, item] of this.events) {
			if (Date.now() - item.event.origin_server_ts >= verificationTimeout) {
				this.events.delete(id);
				continue;
			}
			const { event, flowId, fingerprint, timeline } = item;
			if (item.roomId !== roomId || event.sender !== peer) continue;
			const deviceId = fingerprint !== undefined ? devices.get(fingerprint) : item.deviceId;
			if (
				(fingerprint !== undefined && !deviceId) ||
				(item.deviceId && item.deviceId !== deviceId) ||
				(event.content.from_device !== undefined && event.content.from_device !== deviceId) ||
				(event.type === 'm.room.message' && this.answered.has(id))
			) {
				this.events.delete(id);
				continue;
			}
			// A delayed Megolm key can make start readable first. Keep it bounded and recheck the sender on the next poll.
			if (flowId === awaitingReady && event.type === 'm.key.verification.start') {
				starts.push({ event, flowId, deviceId, timeline });
				continue;
			}
			batch.push({ event, flowId, deviceId, timeline });
		}
		batch.sort((a, b) => a.event.origin_server_ts - b.event.origin_server_ts);
		for (const start of starts) {
			if (
				!batch.some(
					({ event, flowId, timeline }) =>
						flowId === awaitingReady && timeline === start.timeline && event.type === 'm.key.verification.ready',
				)
			)
				continue;
			batch.push(start);
		}
		// A new browser has no local record of requests completed on another device.
		let incoming: string | undefined;
		let crossed: RoomControl | undefined;
		for (const item of batch) {
			const { event, flowId, deviceId, timeline } = item;
			if (event.type !== 'm.room.message') continue;
			if (
				timeline &&
				batch.some(
					(control) =>
						control.timeline &&
						control.flowId === flowId &&
						(!control.deviceId || control.deviceId === deviceId) &&
						(control.event.type === 'm.key.verification.cancel' || control.event.type === 'm.key.verification.done'),
				)
			) {
				this.answer(flowId, event.origin_server_ts + verificationTimeout);
				this.events.delete(event.event_id);
				continue;
			}
			incoming = flowId;
			if (timeline) crossed = item;
		}
		// Only arbitrate unanswered signed requests. A ready or cancellation for our own root takes precedence.
		let selected = current ?? incoming;
		if (crossing && crossed && !batch.some(({ flowId, timeline }) => timeline && flowId === current)) {
			if (crossing === 'yield') selected = crossed.flowId;
			else this.answer(crossed.flowId, crossed.event.origin_server_ts + verificationTimeout);
		}
		return batch.filter(({ flowId, event }) => flowId === selected && this.events.delete(event.event_id));
	}
}
