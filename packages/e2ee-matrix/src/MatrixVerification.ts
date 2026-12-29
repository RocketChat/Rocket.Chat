import {
	DeviceId,
	DeviceLists,
	EventId,
	KeysQueryRequest,
	LocalTrust,
	OtherUserIdentity,
	Qr,
	QrCodeScan,
	QrState,
	RoomId,
	RoomMessageRequest,
	Sas,
	SignatureUploadRequest,
	ToDeviceRequest,
	UserId,
	VerificationMethod,
	type Device,
	type OlmMachine,
	type OwnUserIdentity,
	type VerificationRequest,
} from '@matrix-org/matrix-sdk-crypto-wasm';

import type { DeviceOperations, MatrixRequest } from './MatrixRequest.js';
import {
	MatrixVerificationRoom,
	verificationReference,
	verificationTimeout as timeout,
	type RoomControl,
	type RoomTransport,
} from './MatrixVerificationRoom.js';

type Json = Record<string, unknown>;
type VerificationControl = Extract<DeviceOperations['controlSend']['body'], { type: `m.key.verification.${string}` }>;
type SignatureUpload =
	| { self: true; signatures: DeviceOperations['recover']['body'] }
	| { self: false; signatures: DeviceOperations['trustSign']['body']['signatures'] };
type Key = { keys: Record<string, string>; signatures?: Record<string, Record<string, string>> };
type Directory = {
	device_keys: Record<string, Record<string, Key>>;
	master_keys: Record<string, Key>;
	self_signing_keys: Record<string, Key>;
};

export type VerificationAction =
	| { type: 'poll' }
	| { type: 'accept' | 'sas' | 'show' | 'confirm' | 'cancel' | 'mismatch'; flowId: string }
	| { type: 'request'; deviceId: string }
	| { type: 'requestRoom'; timeline?: true }
	| { type: 'scan'; bytes: Uint8ClampedArray; flowId: string };
export type VerificationState = {
	phase: 'idle' | 'requested' | 'incoming' | 'ready' | 'waiting' | 'sas' | 'qr' | 'scanned' | 'done' | 'cancelled';
	deviceId?: string;
	flowId?: string;
	emoji?: string[];
	emojiDescriptions?: string[];
	canSas?: boolean;
	canShowQr?: boolean;
	canScanQr?: boolean;
	expired?: boolean;
	mismatched?: boolean;
	missingSelfSigning?: 'local' | 'peer';
	confirmed?: boolean;
	trustedIdentity?: boolean;
	timeline?: boolean;
	qr?: Uint8ClampedArray;
	verified: boolean;
	devices: { deviceId: string; fingerprint: string }[];
};

type Target = {
	deviceId: string;
	fingerprint: string;
	master: string;
	signing: string;
	curve: string;
};

type Flow = Target & {
	request: VerificationRequest;
	room?: RoomTransport;
	timeline?: boolean;
	expires: number;
	verification?: Sas | Qr;
	sas?: { emoji: string[]; emojiDescriptions: string[] };
	pixels?: Uint8ClampedArray;
	cancelled?: boolean;
	expired?: boolean;
	mismatched?: boolean;
	missingSelfSigning?: VerificationState['missingSelfSigning'];
	confirmed?: boolean;
	finished?: boolean;
};

type Comparison = { flowId: string; deviceId: string; expires: number; binding: string };

type Result = Target & Pick<Flow, 'cancelled' | 'expired' | 'mismatched' | 'missingSelfSigning' | 'finished'> & { request?: never };
type Handles = (OwnUserIdentity | OtherUserIdentity | Device)[];

// Discard the Rust transaction locally. No control should go to a retired identity.
function discardRequest(request: VerificationRequest): void {
	const cancellation: RoomMessageRequest | ToDeviceRequest | undefined = request.cancel();
	cancellation?.free();
}

function release(flow: Flow | Result): void {
	if (!flow.request) return;
	flow.verification?.free();
	flow.request.free();
}

const methods = [
	VerificationMethod.SasV1,
	VerificationMethod.QrCodeShowV1,
	VerificationMethod.QrCodeScanV1,
	VerificationMethod.ReciprocateV1,
];
const prefix = 'm.key.verification.';
const missingSelfSigningCode = 'chat.rocket.missing_self_signing';
const publicKey = (key?: Key) => key && Object.values(key.keys)[0];
const roomMethods = [VerificationMethod.SasV1];

function freshRequest(content: Json): content is Json & { from_device: string; timestamp: number; transaction_id: string } {
	const { from_device, transaction_id, timestamp } = content;
	const now = Date.now();
	return (
		typeof from_device === 'string' &&
		typeof transaction_id === 'string' &&
		typeof timestamp === 'number' &&
		now - timestamp < timeout &&
		timestamp - now <= 300_000
	);
}

// Rust resolves simultaneous starts. Follow the selected SAS, never replace a comparison already shown to the user.
function refreshComparison(flow: Flow, events: Json[]) {
	const previous = flow.verification;
	if (previous instanceof Sas && !flow.confirmed && !previous.canBePresented() && events.some(({ type }) => type === `${prefix}start`)) {
		previous.free();
		flow.verification = undefined;
		flow.sas = undefined;
	}
	flow.verification ??= flow.request.getVerification();
}

function hasVerifiedSignature(identity: OtherUserIdentity, directory: Directory, peer: string, signer: string) {
	return !!directory.master_keys[peer].signatures?.[signer] && identity.isVerified() && !identity.hasVerificationViolation();
}

export class MatrixVerification {
	private readonly flows = new Map<string, Flow | Result>();

	private readonly store: string;

	private readonly comparisons: Map<string, Comparison>;

	readonly inbox: MatrixVerificationRoom;

	constructor(
		private readonly machine: OlmMachine,
		private readonly request: MatrixRequest,
	) {
		const login = JSON.stringify([machine.userId.toString(), machine.deviceId.toString()]);
		this.store = `rc-matrix:${login}`;
		this.inbox = new MatrixVerificationRoom(`${this.store}:verification`);
		this.comparisons = new Map(JSON.parse(localStorage.getItem(`${this.store}:comparisons`) ?? '[]'));
		const count = this.comparisons.size;
		for (const [id, comparison] of this.comparisons) {
			if (comparison.expires <= Date.now()) this.comparisons.delete(id);
		}
		if (this.comparisons.size !== count) this.saveComparisons();
	}

	close(): void {
		for (const flow of this.flows.values()) {
			if (flow.request && flow.room) discardRequest(flow.request);
			release(flow);
		}
		this.flows.clear();
	}

	private async mark(item: ToDeviceRequest | RoomMessageRequest | SignatureUploadRequest, result: Json): Promise<void> {
		if (result.failures && Object.keys(result.failures).length) throw new Error('Matrix verification delivery failed');
		if (item.id) await this.machine.markRequestAsSent(item.id, item.type, JSON.stringify(result));
	}

	private async send(flow: Flow, item?: ToDeviceRequest | RoomMessageRequest): Promise<void> {
		if (!item) return;
		if (item instanceof RoomMessageRequest) {
			const content = JSON.parse(item.body);
			if (
				!flow.room ||
				flow.room.roomId !== item.room_id ||
				!item.event_type.startsWith(prefix) ||
				verificationReference(content) !== flow.request.flowId
			)
				throw new Error('Unexpected Matrix verification room');
			const eventId = await this.deliverControl(flow, flow.room, item.event_type, content);
			await this.mark(item, { event_id: eventId });
			return;
		}
		if (flow.room) throw new Error('Expected Matrix room verification event');
		const peer = flow.request.otherUserId.toString();
		const { messages }: Pick<VerificationControl, 'messages'> = JSON.parse(item.body);
		const content = messages[peer]?.[flow.deviceId] ?? messages[peer]?.['*'];
		if (!item.event_type.startsWith(prefix) || content?.transaction_id !== flow.request.flowId) {
			throw new Error('Unexpected Matrix verification recipient');
		}
		const result = await this.request('controlSend', {
			type: item.event_type,
			txnId: item.txn_id,
			messages: { [peer]: { [flow.deviceId]: content } },
		} as VerificationControl);
		await this.mark(item, result);
	}

	private async deliverControl(flow: Flow, room: RoomTransport, type: string, content: Json) {
		const send = () => room.send(type, content, flow.master, flow.signing, !!flow.timeline);
		if (!flow.timeline) return send();

		// Only a signed follow-up has a stable receipt. Never repeat a new request or retry a server refusal.
		try {
			return await send().catch((error: unknown) => {
				if (!(error instanceof TypeError) || Date.now() >= flow.expires) throw error;
				return send();
			});
		} catch (error) {
			// Rust already advanced past this step. Leave the interrupted transaction for cancellation, not a stale comparison.
			if (!flow.cancelled && !flow.confirmed) {
				discardRequest(flow.request);
				flow.cancelled = true;
			}
			throw error;
		}
	}

	// The machine also queues unrelated room keys, recovery requests and other peers' verification messages.
	private async flush(flow: Flow): Promise<void> {
		const peer = flow.request.otherUserId.toString();
		const self = flow.request.isSelfVerification();
		for (const item of await this.machine.outgoingRequests()) {
			if (item instanceof RoomMessageRequest && item.room_id === flow.room?.roomId && item.event_type.startsWith(prefix)) {
				if (verificationReference(JSON.parse(item.body)) === flow.request.flowId) await this.send(flow, item);
			}
			if (!flow.room && item instanceof ToDeviceRequest && item.event_type.startsWith(prefix)) {
				const targets = JSON.parse(item.body).messages[peer];
				if ((targets?.[flow.deviceId] ?? targets?.['*'])?.transaction_id === flow.request.flowId) await this.send(flow, item);
			}
			if (!(item instanceof SignatureUploadRequest) || !flow.verification?.isDone() || !flow.confirmed) continue;
			const upload: SignatureUpload = { self, signatures: JSON.parse(item.body) };
			const { signatures } = upload;
			const targets = signatures[peer];
			if (!targets || Object.keys(signatures).length !== 1 || Object.keys(targets).length !== 1) continue;
			if (self && targets[flow.master]) {
				// Pending devices verify their own master locally; they may not publish signatures on the account.
				await this.mark(item, {});
			} else if (targets[self ? flow.deviceId : flow.master]) {
				// Keep the warning until the directory confirms exactly the replacement Rust just signed, even after a reload.
				if (flow.room && localStorage.getItem(flow.room.changeKey)) {
					localStorage.setItem(flow.room.changeKey, JSON.stringify([flow.master, flow.signing]));
				}
				const result = upload.self
					? await this.request('signatures', upload.signatures)
					: await this.request('trustSign', { signatures: upload.signatures });
				await this.mark(item, result);
			}
		}
	}

	private async cancel(flow: Flow, code: string): Promise<void> {
		flow.cancelled = true;
		flow.expired = code === 'm.timeout';
		flow.mismatched = code === 'm.mismatched_sas';
		flow.pixels = undefined;
		const item: RoomMessageRequest | ToDeviceRequest | undefined = flow.verification
			? flow.verification.cancelWithCode(code)
			: flow.request.cancel();
		// Once the signed request expires the room no longer admits even a cancellation.
		if (flow.timeline && Date.now() >= flow.expires) {
			item?.free();
			return;
		}
		await this.send(flow, item);
	}

	private async act(flow: Flow, action: VerificationAction): Promise<void> {
		const { request, verification } = flow;
		switch (action.type) {
			case 'accept':
				if (!request.weStarted() && !request.isReady()) await this.send(flow, request.acceptWithMethods(flow.room ? roomMethods : methods));
				break;
			case 'sas': {
				if (!request.isReady() || verification) break;
				const result: [Sas, ToDeviceRequest | RoomMessageRequest] | undefined = await request.startSas();
				if (!result) throw new Error('Matrix SAS unavailable');
				flow.verification = result[0];
				await this.send(flow, result[1]);
				break;
			}
			case 'show': {
				if (!request.isReady() || verification) break;
				const qr: Qr | undefined = await request.generateQrCode();
				if (!qr) throw new Error('Matrix QR unavailable');
				flow.verification = qr;
				flow.pixels = qr.toQrCode().renderIntoBuffer();
				break;
			}
			case 'scan': {
				if (!request.isReady() || verification) break;
				const qr: Qr = await request.scanQrCode(QrCodeScan.fromBytes(action.bytes));
				flow.verification = qr;
				flow.confirmed = true;
				await this.send(flow, qr.reciprocate());
				break;
			}
			case 'confirm':
				if (verification instanceof Sas && verification.canBePresented() && !verification.haveWeConfirmed()) {
					flow.confirmed = true;
					for (const item of await verification.confirm()) await this.send(flow, item);
				} else if (verification instanceof Qr && verification.state() === QrState.Scanned) {
					flow.confirmed = true;
					await this.send(flow, verification.confirmScanning());
				}
				break;
			case 'cancel':
			case 'mismatch':
				await this.cancel(flow, action.type === 'mismatch' && verification instanceof Sas ? 'm.mismatched_sas' : 'm.user');
		}
	}

	private async device(peer: string, deviceId: string, key: Key, handles: Handles): Promise<Device> {
		const device: Device | undefined = await this.machine.getDevice(new UserId(peer), new DeviceId(deviceId), 0);
		if (device) handles.push(device);
		if (
			!device ||
			device.isBlacklisted() ||
			device.isDeleted() ||
			device.ed25519Key?.toBase64() !== key.keys[`ed25519:${deviceId}`] ||
			device.curve25519Key?.toBase64() !== key.keys[`curve25519:${deviceId}`] ||
			(peer !== this.machine.userId.toString() && !device.isCrossSignedByOwner())
		)
			throw new Error('Unaccepted Matrix verification device');
		return device;
	}

	private async load(
		peer: string,
		keys: Json,
		master: string,
		signing: string,
		handles: Handles,
	): Promise<OwnUserIdentity | OtherUserIdentity> {
		// Satisfy the initial identity lookup without consuming a query that covers other room participants.
		const pending = (await this.machine.outgoingRequests()).find((item): item is KeysQueryRequest => {
			if (!(item instanceof KeysQueryRequest)) return false;
			const users = Object.keys(JSON.parse(item.body).device_keys);
			return users.length === 1 && users[0] === peer;
		});
		const query = pending ?? this.machine.queryKeysForUsers([new UserId(peer)]);
		await this.machine.markRequestAsSent(query.id, query.type, JSON.stringify(keys));
		const identity: OwnUserIdentity | OtherUserIdentity | undefined = await this.machine.getIdentity(new UserId(peer));
		if (identity) handles.push(identity);
		if (!identity || publicKey(JSON.parse(identity.masterKey)) !== master || publicKey(JSON.parse(identity.selfSigningKey)) !== signing) {
			throw new Error('Unaccepted Matrix verification identity');
		}
		return identity;
	}

	private async declineApproval(deviceId: string, transactionId: string) {
		const content = { transaction_id: transactionId, code: missingSelfSigningCode, reason: 'This device lacks the self-signing key.' };
		await this.request('controlSend', {
			type: 'm.key.verification.cancel',
			txnId: crypto.randomUUID(),
			messages: { [this.machine.userId.toString()]: { [deviceId]: content } },
		});
	}

	private async begin(peer: string, device: Device, target: Target, incoming?: Json): Promise<Flow | Result | undefined> {
		if (incoming !== undefined && !freshRequest(incoming)) return;
		const self = peer === this.machine.userId.toString();
		const status = await this.machine.crossSigningStatus();
		if (!self && !status.hasUserSigning) throw new Error('Matrix verification requires signing keys');
		if (self && !status.hasSelfSigning && !device.isCrossSignedByOwner()) {
			if (incoming) await this.declineApproval(target.deviceId, incoming.transaction_id);
			return { ...target, cancelled: true, missingSelfSigning: 'local' };
		}
		let flow: Flow;
		if (incoming) {
			const { timestamp, transaction_id } = incoming;
			const event = { sender: peer, type: `${prefix}request`, content: incoming };
			await this.machine.receiveSyncChangesMsc4186(JSON.stringify([event]), new DeviceLists(), new Map());
			const request = this.machine.getVerificationRequest(new UserId(peer), transaction_id);
			if (!request || request.otherDeviceId?.toString() !== target.deviceId) {
				request?.free();
				return;
			}
			flow = { ...target, request, expires: timestamp + timeout };
		} else {
			const [request, item] = device.requestVerification(methods);
			flow = { ...target, request, expires: Date.now() + timeout };
			try {
				await this.send(flow, item);
			} catch (error) {
				release(flow);
				throw error;
			}
		}
		return flow;
	}

	private recordCancellation(flow: Flow) {
		const { request } = flow;
		const info = request.cancelInfo;
		const code = info?.cancelCode();
		info?.free();
		flow.cancelled = true;
		flow.expired = code === 'm.timeout';
		flow.mismatched = code === 'm.mismatched_sas';
		if (code === missingSelfSigningCode && !flow.room && request.isSelfVerification() && request.weStarted()) {
			flow.missingSelfSigning = 'peer';
		}
		flow.pixels = undefined;
	}

	private async advance(flow: Flow, action: VerificationAction, events: Json[]): Promise<void> {
		const { request, deviceId } = flow;
		if (flow.confirmed && flow.verification?.isDone()) {
			await this.flush(flow);
			return;
		}
		// Another tab can replace a comparison before this tab receives its next update.
		if (!('flowId' in action) || action.flowId !== request.flowId) action = { type: 'poll' };
		if (Date.now() >= flow.expires || request.timedOut() || (flow.verification instanceof Sas && flow.verification.timedOut())) {
			await this.cancel(flow, 'm.timeout');
			return;
		}
		if (action.type === 'cancel' || action.type === 'mismatch') {
			await this.act(flow, action);
			return;
		}
		// A confirmation belongs to the comparison already displayed, never to one arriving in this poll.
		const presented =
			action.type !== 'confirm' ||
			(flow.sas && flow.verification instanceof Sas && flow.verification.canBePresented()) ||
			(flow.verification instanceof Qr && flow.verification.hasBeenScanned());
		const peer = request.otherUserId.toString();
		if (flow.room) {
			for (const event of events) await this.machine.receiveVerificationEvent(JSON.stringify(event), new RoomId(flow.room.roomId));
		} else {
			await this.receiveControls(events, peer, request.flowId, deviceId);
		}
		refreshComparison(flow, events);
		const { verification } = flow;
		if (request.isCancelled() || verification?.isCancelled() || request.isPassive()) {
			this.recordCancellation(flow);
		} else {
			if (verification instanceof Sas && !verification.hasBeenAccepted()) await this.send(flow, verification.accept());
			if (presented) await this.act(flow, action);
		}
		await this.flush(flow);
		await this.prepareEmoji(flow);
	}

	private async prepareEmoji(flow: Flow): Promise<void> {
		const { verification } = flow;
		if (flow.cancelled || flow.sas || !(verification instanceof Sas) || !verification.canBePresented() || verification.haveWeConfirmed())
			return;

		// A decimal-only SAS is presentable to Rust, but we can only compare emoji.
		const items = verification.emoji();
		if (items?.length !== 7) {
			for (const item of items ?? []) item.free();
			await this.cancel(flow, 'm.unknown_method');
			return;
		}
		const emoji = [];
		const emojiDescriptions = [];
		for (const item of items) {
			emoji.push(item.symbol);
			emojiDescriptions.push(item.description);
			item.free();
		}
		flow.sas = { emoji, emojiDescriptions };
	}

	private async receiveControls(events: Json[], peer: string, flowId: string, deviceId: string) {
		const batch = events.filter(({ sender, type, content }) => {
			if (sender !== peer || typeof type !== 'string' || !type.startsWith(prefix) || type === `${prefix}request`) return false;
			const { transaction_id, from_device } = content as Json;
			return transaction_id === flowId && (!from_device || from_device === deviceId);
		});
		// Control messages carry no key counts. An absent count must not reset the device's key pool.
		if (batch.length) await this.machine.receiveSyncChangesMsc4186(JSON.stringify(batch), new DeviceLists(), new Map());
	}

	private async prepare(peer: string, keys: Json, selected: unknown, handles: Handles, flow?: Flow | Result) {
		const self = peer === this.machine.userId.toString();
		const current = this.machine.deviceId.toString();
		const directory = keys as Directory;
		const master = publicKey(directory.master_keys?.[peer]);
		const signing = publicKey(directory.self_signing_keys?.[peer]);
		const advertised = directory.device_keys[peer];
		if (!master || !signing || !advertised) throw new Error('Missing Matrix verification identity');
		const signed = (key: Key) => !!key.signatures?.[peer]?.[`ed25519:${signing}`];
		const devices = Object.entries(advertised)
			.filter(([id, key]) => !self || (id !== current && (signed(key) || signed(advertised[current]))))
			.map(([deviceId, key]) => ({ deviceId, fingerprint: key.keys[`ed25519:${deviceId}`] }));
		if (flow) {
			const { deviceId } = flow;
			const key = advertised[deviceId]?.keys;
			if (
				flow.master !== master ||
				flow.signing !== signing ||
				key?.[`ed25519:${deviceId}`] !== flow.fingerprint ||
				key?.[`curve25519:${deviceId}`] !== flow.curve
			) {
				flow.cancelled = true;
				flow.request?.cancel();
				if (flow.request) this.retire(peer, flow);
			}
		}
		const active = flow && !flow.cancelled && !flow.finished;
		const retained = flow?.cancelled ? undefined : flow?.deviceId;
		const target = active ? flow.deviceId : (selected ?? retained);
		// Only load the selected pending sibling. An unrelated pending enrollment must never enter the room recipient set.
		const filtered = self
			? Object.fromEntries(Object.entries(advertised).filter(([id, key]) => id === current || id === target || signed(key)))
			: advertised;
		const identity = await this.load(peer, { ...keys, device_keys: { [peer]: filtered } }, master, signing, handles);
		return { devices, master, signing, target, advertised, identity, active, self, current, signed };
	}

	private retire(peer: string, flow: Flow): void {
		const { deviceId, fingerprint, master, signing, curve, finished, cancelled, expired, mismatched, missingSelfSigning } = flow;
		this.flows.set(peer, { deviceId, fingerprint, master, signing, curve, finished, cancelled, expired, mismatched, missingSelfSigning });
		release(flow);
	}

	private async beginRoom(
		peer: string,
		room: RoomTransport,
		identity: OtherUserIdentity,
		targets: Map<string, Target>,
		timeline: boolean,
		incoming?: RoomControl,
	): Promise<Flow | undefined> {
		const first = targets.values().next().value;
		if (!first || !(await this.machine.crossSigningStatus()).hasUserSigning) throw new Error('Matrix verification requires signing keys');
		if (incoming) {
			const { event, deviceId } = incoming;
			const target = deviceId && targets.get(deviceId);
			if (!target) return;
			await this.machine.receiveVerificationEvent(JSON.stringify(event), new RoomId(room.roomId));
			const request = this.machine.getVerificationRequest(new UserId(peer), event.event_id);
			if (!request || request.roomId?.toString() !== room.roomId || request.otherDeviceId?.toString() !== deviceId) {
				request?.free();
				return;
			}
			return { ...target, request, room, timeline: incoming.timeline, expires: event.origin_server_ts + timeout };
		}
		const { master, signing } = first;
		const content = { ...JSON.parse(identity.verificationRequestContent(roomMethods)), msgtype: `${prefix}request` };
		const expires = Date.now() + timeout;
		const eventId = await room.send('m.room.message', content, master, signing, timeline);
		const request = identity.requestVerification(new RoomId(room.roomId), new EventId(eventId), roomMethods);
		// A person request is addressed to the identity, not to an arbitrary first device.
		return { master, signing, request, room, timeline, expires, deviceId: '', curve: '', fingerprint: '' };
	}

	private currentRoomFlow(id: string, targets: Map<string, Target>) {
		const flow = this.flows.get(id);
		if (!flow?.request) return;
		const bound = targets.get(flow.deviceId);
		const root = targets.values().next().value;
		if (
			flow.master === root?.master &&
			flow.signing === root.signing &&
			(!flow.deviceId || (bound?.curve === flow.curve && bound.fingerprint === flow.fingerprint))
		)
			return flow;
		// Never apply an action on the previous comparison to the replacement request.
		discardRequest(flow.request);
		flow.cancelled = true;
		if (!flow.request.weStarted()) this.inbox.answer(flow.request.flowId, flow.expires);
		this.retire(id, flow);
	}

	private async binding({ master, signing, fingerprint, curve }: Target) {
		const own = localStorage.getItem(`${this.store}:own-signing`);
		const data = JSON.stringify([own, master, signing, fingerprint, curve]);
		const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
		return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
	}

	private saveComparisons() {
		if (this.comparisons.size) localStorage.setItem(`${this.store}:comparisons`, JSON.stringify([...this.comparisons]));
		else localStorage.removeItem(`${this.store}:comparisons`);
	}

	// Only the elected device owner can lose the live Rust transaction. Followers still use that owner's flow.
	private async interruptComparison(
		id: string,
		room: RoomTransport,
		peer: string,
		targets: Map<string, Target>,
		fingerprints: Map<string, string>,
	) {
		const saved = this.comparisons.get(id);
		if (!saved) return;
		const target = targets.get(saved.deviceId);
		if (target && saved.expires > Date.now() && saved.binding === (await this.binding(target))) {
			const batch = this.inbox.take(room.roomId, peer, fingerprints, saved.flowId, false);
			const ended = batch.find(
				({ timeline, deviceId, event }) =>
					timeline && (!deviceId || deviceId === target.deviceId) && (event.type === `${prefix}cancel` || event.type === `${prefix}done`),
			);
			if (!ended) {
				await room.send(
					`${prefix}cancel`,
					{
						'code': 'm.user',
						'reason': 'Verification interrupted',
						'm.relates_to': { rel_type: 'm.reference', event_id: saved.flowId },
					},
					target.master,
					target.signing,
					true,
				);
			}
			if (ended?.event.type !== `${prefix}done`) this.flows.set(id, { ...target, cancelled: true });
		}
		this.comparisons.delete(id);
		this.saveComparisons();
	}

	private async advanceRoom(id: string, flow: Flow, action: VerificationAction, targets: Map<string, Target>, batch: RoomControl[]) {
		const unbound = !flow.deviceId;
		const events = [];
		for (const { event, deviceId, flowId, timeline } of batch) {
			if (flowId !== flow.request.flowId || event.type === 'm.room.message') continue;
			if (!flow.deviceId && deviceId && event.type === `${prefix}ready`) {
				// A Rust client may answer a signed invitation over Megolm. Never switch back to clear controls.
				if (flow.timeline && !timeline && flow.request.weStarted()) flow.timeline = false;
				if (timeline === flow.timeline) Object.assign(flow, targets.get(deviceId));
			}
			if (timeline !== flow.timeline) continue;
			if (flow.deviceId ? !deviceId || deviceId === flow.deviceId : event.type === `${prefix}cancel`) events.push(event);
		}
		const { request, expires, deviceId } = flow;
		const accepting = action.type === 'accept' && action.flowId === request.flowId;
		if (flow.timeline && deviceId && (unbound || accepting) && !this.comparisons.has(id)) {
			// Persist cancellation authority before sending ready, never a challenge, confirmation or signing material.
			if (!request.weStarted()) this.inbox.answer(request.flowId, expires);
			this.comparisons.set(id, { flowId: request.flowId, expires, deviceId, binding: await this.binding(flow) });
			this.saveComparisons();
		}
		await this.advance(flow, action, events);
		if ((flow.cancelled || flow.verification?.isDone()) && this.comparisons.delete(id)) this.saveComparisons();
		if (!request.weStarted() && (request.isReady() || flow.cancelled)) this.inbox.answer(request.flowId, expires);
	}

	private async selectRoomFlow(
		id: string,
		room: RoomTransport,
		peer: string,
		action: VerificationAction,
		targets: Map<string, Target>,
		fingerprints: Map<string, string>,
	) {
		const flow = this.currentRoomFlow(id, targets);
		const user = this.machine.userId.toString();
		this.inbox.receiveTimeline(room, peer, user, targets);
		if (!flow) await this.interruptComparison(id, room, peer, targets, fingerprints);

		// Prefer the lower Matrix ID when two unaccepted requests cross. Neither request counts as consent.
		const canCross = flow?.timeline && !flow.deviceId && action.type !== 'cancel' && action.type !== 'mismatch';
		const preference = user < peer ? 'keep' : 'yield';
		const batch = this.inbox.take(
			room.roomId,
			peer,
			fingerprints,
			flow?.request.flowId,
			!flow?.deviceId,
			canCross ? preference : undefined,
		);
		if (!flow || !batch.length || batch[0].flowId === flow.request.flowId) return { flow, batch };

		flow.room = room;
		await this.cancel(flow, 'm.user');
		this.retire(id, flow);
		return { flow: undefined, batch };
	}

	async roomStep(peer: string, action: VerificationAction, keys: Json, room: RoomTransport): Promise<VerificationState> {
		if (action.type === 'request' || action.type === 'scan' || action.type === 'show') throw new Error('Expected Matrix room SAS');
		const id = JSON.stringify([room.roomId, peer]);
		const handles: Handles = [];
		try {
			const { devices, master, signing, advertised, identity } = await this.prepare(peer, keys, undefined, handles);
			if (!(identity instanceof OtherUserIdentity)) throw new Error('Expected another Matrix user');
			const verified = hasVerifiedSignature(identity, keys as Directory, peer, this.machine.userId.toString());
			const change = localStorage.getItem(room.changeKey);
			const trusted = verified && (!change || change === JSON.stringify([master, signing]));
			const state = (phase: VerificationState['phase'], deviceId?: string): VerificationState => ({
				phase,
				deviceId,
				devices,
				verified: phase === 'done',
				trustedIdentity: phase === 'done' || trusted,
			});
			const targets = new Map<string, Target>();
			const fingerprints = new Map<string, string>();
			for (const entry of devices) {
				const { deviceId } = entry;
				await this.device(peer, deviceId, advertised[deviceId], handles);
				const curve = advertised[deviceId].keys[`curve25519:${deviceId}`];
				targets.set(deviceId, { ...entry, master, signing, curve });
				fingerprints.set(`${curve}:${entry.fingerprint}`, deviceId);
			}
			const { flow: selected, batch } = await this.selectRoomFlow(id, room, peer, action, targets, fingerprints);
			let flow = selected;
			if (!flow) {
				const incoming = batch.findLast(({ event }) => event.type === 'm.room.message');
				if (!incoming && action.type !== 'requestRoom') {
					const saved = this.flows.get(id);
					if (saved?.cancelled) return { ...state('cancelled'), expired: saved.expired, mismatched: saved.mismatched };
					return trusted ? state('done', saved?.deviceId) : state('idle');
				}
				await this.machine.receiveSyncChangesMsc4186('[]', new DeviceLists(), new Map());
				flow = await this.beginRoom(peer, room, identity, targets, action.type === 'requestRoom' && !!action.timeline, incoming);
				if (!flow) return state('cancelled');
				this.flows.set(id, flow);
				action = { type: 'poll' };
			}
			flow.room = room;
			await this.advanceRoom(id, flow, action, targets, batch);
			if (flow.cancelled) return { ...state('cancelled'), expired: flow.expired, mismatched: flow.mismatched };
			if (!flow.verification?.isDone() || !flow.confirmed) {
				return { ...state('waiting', flow.deviceId || undefined), ...this.presentation(flow), timeline: flow.timeline };
			}
			if (!verified)
				return { ...state('waiting', flow.deviceId), timeline: flow.timeline, flowId: flow.request.flowId, confirmed: flow.confirmed };
			flow.finished = true;
			return state('done', flow.deviceId);
		} finally {
			for (const handle of handles) handle.free();
			const flow = this.flows.get(id);
			if (flow?.request && (flow.finished || flow.cancelled)) this.retire(id, flow);
		}
	}

	async step(peer: string, action: VerificationAction, keys: Json, events: Json[]): Promise<VerificationState> {
		const handles: Handles = [];
		try {
			return await this.update(peer, action, keys, events, handles);
		} finally {
			for (const handle of handles) handle.free();
			const flow = this.flows.get(peer);
			if (flow?.request && (flow.finished || flow.cancelled)) this.retire(peer, flow);
		}
	}

	// Decline other pending siblings without replacing a live comparison.
	private async declineOtherRequests(
		peer: string,
		events: Json[],
		starting: Json | undefined,
		prepared: Awaited<ReturnType<MatrixVerification['prepare']>>,
	) {
		const { devices, signed, advertised, active } = prepared;
		const activeId = active ? this.flows.get(peer)?.request?.flowId : undefined;
		let canSign: boolean | undefined;
		for (const { sender, type, content } of events) {
			if (sender !== peer || type !== `${prefix}request` || content === starting) continue;
			const candidate = content as Json;
			if (!freshRequest(candidate) || candidate.transaction_id === activeId) continue;
			const { from_device: id } = candidate;
			if (!devices.some(({ deviceId }) => deviceId === id) || signed(advertised[id])) continue;
			canSign ??= (await this.machine.crossSigningStatus()).hasSelfSigning;
			if (canSign) break;
			await this.declineApproval(id, candidate.transaction_id);
		}
	}

	private async refusalResolved(flow: Flow | Result, { advertised, current, signed }: Awaited<ReturnType<MatrixVerification['prepare']>>) {
		if (!flow.missingSelfSigning) return false;
		const local = flow.missingSelfSigning === 'local';
		const pending = advertised[local ? flow.deviceId : current];
		return !pending || signed(pending) || (local && (await this.machine.crossSigningStatus()).hasSelfSigning);
	}

	private async finishComparison(
		peer: string,
		flow: Flow | Result,
		device: Device,
		prepared: Awaited<ReturnType<MatrixVerification['prepare']>>,
		handles: Handles,
	): Promise<VerificationState> {
		const { identity, devices, self, current, advertised } = prepared;
		const { deviceId } = flow;
		const waiting = { phase: 'waiting', verified: false, confirmed: true, deviceId, devices } as const;
		if (!identity.isVerified() || !device.isCrossSigningTrusted()) {
			if (!flow.finished) return waiting;
			flow.cancelled = true;
			return { phase: 'cancelled', verified: false, deviceId, devices };
		}
		if (self) {
			const own = await this.device(peer, current, advertised[current], handles);
			if (!own.isCrossSignedByOwner()) return waiting;
			if (!device.isLocallyTrusted()) await device.setLocalTrust(LocalTrust.Verified);
		}
		flow.finished = true;
		return { phase: 'done', verified: true, deviceId, devices };
	}

	private async update(peer: string, action: VerificationAction, keys: Json, events: Json[], handles: Handles): Promise<VerificationState> {
		let flow = this.flows.get(peer);
		const incoming = events.find((e) => e.sender === peer && e.type === `${prefix}request`)?.content as Json | undefined;
		const selected = action.type === 'request' ? action.deviceId : incoming?.from_device;
		const prepared = await this.prepare(peer, keys, selected, handles, flow);
		const { devices, master, signing, target, advertised, active, self } = prepared;
		if (self && incoming)
			await this.declineOtherRequests(peer, events, !active && action.type !== 'request' ? incoming : undefined, prepared);
		const state = (phase: VerificationState['phase']): VerificationState => ({
			phase,
			devices,
			deviceId: flow?.deviceId,
			verified: phase === 'done',
		});
		const cancelled = ({ expired, mismatched, missingSelfSigning }: Flow | Result): VerificationState => ({
			...state('cancelled'),
			expired,
			mismatched,
			missingSelfSigning,
		});
		if (flow?.cancelled && !selected) {
			if (await this.refusalResolved(flow, prepared)) {
				this.flows.delete(peer);
				return { phase: 'idle', devices, verified: false };
			}
			return cancelled(flow);
		}
		if (!target) return state('idle');
		const entry = devices.find((d) => d.deviceId === target);
		if (!entry) {
			if (flow && active) flow.cancelled = true;
			return state('cancelled');
		}
		const { deviceId } = entry;
		const device = await this.device(peer, deviceId, advertised[deviceId], handles);
		if (!active && selected) {
			// A local refusal can replace this result without starting another Rust transaction.
			if (flow?.finished) await this.machine.receiveSyncChangesMsc4186('[]', new DeviceLists(), new Map());
			const curve = advertised[deviceId].keys[`curve25519:${deviceId}`];
			flow = await this.begin(peer, device, { ...entry, master, signing, curve }, action.type === 'request' ? undefined : incoming);
			if (!flow) return state('cancelled');
			this.flows.set(peer, flow);
			if (flow.cancelled) return cancelled(flow);
		}
		if (!flow) return state('idle');
		if (flow.request) {
			await this.advance(flow, action, events);
			if (flow.cancelled) return cancelled(flow);
			if (!flow.verification?.isDone() || !flow.confirmed) {
				return { ...this.presentation(flow), devices, deviceId, verified: false };
			}
			flow.pixels = undefined;
		}
		return this.finishComparison(peer, flow, device, prepared, handles);
	}

	private presentation(flow: Flow) {
		return { flowId: flow.request.flowId, confirmed: flow.confirmed, ...this.challenge(flow) };
	}

	private challenge({
		request,
		verification,
		sas,
		pixels,
		room,
	}: Flow): Pick<VerificationState, 'phase' | 'emoji' | 'emojiDescriptions' | 'qr' | 'canSas' | 'canShowQr' | 'canScanQr'> {
		if (sas && verification instanceof Sas && !verification.haveWeConfirmed()) return { phase: 'sas', ...sas };
		if (verification instanceof Qr) {
			if (verification.state() === QrState.Scanned) return { phase: 'scanned' };
			if (verification.state() === QrState.Created) return { phase: 'qr', qr: pixels };
		}
		if (verification) return { phase: 'waiting' };
		if (request.isReady()) {
			if (room) return { phase: 'ready' };
			const ours: VerificationMethod[] = request.ourSupportedMethods ?? [];
			const other: VerificationMethod[] = request.theirSupportedMethods ?? [];
			const qr = ours.includes(VerificationMethod.ReciprocateV1) && other.includes(VerificationMethod.ReciprocateV1);
			return {
				phase: 'ready',
				canSas: ours.includes(VerificationMethod.SasV1) && other.includes(VerificationMethod.SasV1),
				canShowQr: qr && ours.includes(VerificationMethod.QrCodeShowV1) && other.includes(VerificationMethod.QrCodeScanV1),
				canScanQr: qr && ours.includes(VerificationMethod.QrCodeScanV1) && other.includes(VerificationMethod.QrCodeShowV1),
			};
		}
		return { phase: request.weStarted() ? 'requested' : 'incoming' };
	}
}
