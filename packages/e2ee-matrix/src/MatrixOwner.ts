import { type MatrixDevice, MatrixIdentityChangedError, MissingRoomKeyError } from './MatrixDevice.js';
import { reportMatrixFailure } from './MatrixDiagnostics.js';
import { MatrixDirectoryUnavailableError, MatrixRoomKeyDeniedError } from './MatrixFailures.js';
import { MatrixLocalKeysError } from './MatrixLocalKeys.js';
import { isMatrixLoginParked } from './MatrixLogin.js';
import { matrixOwnerLock } from './MatrixStorage.js';
import { getMatrixStorage } from './storage.js';

export type DeviceContext = { userId: string; deviceId: string; rid?: string; deviceRevision?: string; audience?: string };

type Open = (context: DeviceContext, current: () => DeviceContext) => Promise<MatrixDevice>;
type Operation<T> = (device: MatrixDevice) => Promise<T>;

const methods: Record<Exclude<keyof MatrixDevice, 'close'>, true> = {
	publish: true,
	devices: true,
	inspectRoom: true,
	approve: true,
	rename: true,
	revoke: true,
	setupRecovery: true,
	checkRecovery: true,
	confirmRecovery: true,
	recover: true,
	backup: true,
	restore: true,
	stageIdentityReset: true,
	finishIdentityReset: true,
	rotateRecovery: true,
	commitRotation: true,
	cancelRotation: true,
	verification: true,
	gossip: true,
	sync: true,
	encrypt: true,
	decrypt: true,
};

type Call = { type: 'call'; seq: number; context: DeviceContext; method: keyof MatrixDevice; args: unknown[] };
type Reply = {
	type: 'reply';
	seq: number;
	value?: unknown;
	error?: 'identity' | 'missing' | 'directory' | 'room-key-denied' | 'local-keys' | 'other';
	message?: string;
	reason?: MissingRoomKeyError['reason'];
};
type Message = Call | Reply | { type: 'discover' | 'owner'; seq: number } | { type: 'changed' | 'synced' | 'revoked' };
type Envelope = { from: string; to?: string; iv: Uint8Array<ArrayBuffer>; ciphertext: ArrayBuffer };

const ended = () => new Error('Matrix session ended');
const changed = () => new Error('Matrix owner changed');
const encode = (value: string) => new TextEncoder().encode(value);

async function channelKey(login: string, deviceId: string) {
	const material = await crypto.subtle.importKey('raw', encode(login), 'HKDF', false, ['deriveKey']);
	return crypto.subtle.deriveKey(
		{ name: 'HKDF', hash: 'SHA-256', salt: encode(deviceId), info: encode('rc-matrix:rpc:v1') },
		material,
		{ name: 'AES-GCM', length: 256 },
		false,
		['encrypt', 'decrypt'],
	);
}

const algorithm = (from: string, to: string | undefined, iv: Uint8Array<ArrayBuffer>) => ({
	name: 'AES-GCM',
	iv,
	additionalData: encode(JSON.stringify([from, to])),
});

// QR pixels are the only binary fields in MatrixDevice's public API.
const serialize = (message: Message) =>
	encode(JSON.stringify(message, (_, value: unknown) => (value instanceof Uint8ClampedArray ? Array.from(value) : value)));
const deserialize = (bytes: ArrayBuffer): Message =>
	JSON.parse(new TextDecoder().decode(bytes), (key, value: unknown) =>
		(key === 'bytes' || key === 'qr') && Array.isArray(value) ? new Uint8ClampedArray(value) : value,
	) as Message;

// A fresh contender identity fences off replies and requests from previous ownership periods, including a restored page.
class Contender {
	private readonly id = crypto.randomUUID();

	private readonly channel: BroadcastChannel;

	private readonly stop = new AbortController();

	private readonly election: Promise<void>;

	private ready = Promise.withResolvers<void>();

	private readonly release = Promise.withResolvers<void>();

	private leader?: string;

	private device?: MatrixDevice;

	private account?: DeviceContext;

	private context?: DeviceContext;

	private queue = Promise.resolve();

	private seq = 0;

	private readonly seen = new Map<string, number>();

	private pending?: { seq: number; resolve: (value: unknown) => void; reject: (error: Error) => void };

	private closing?: Promise<void>;

	constructor(
		private readonly deviceId: string,
		private readonly key: Promise<CryptoKey>,
		private readonly open: Open,
		private readonly onOwner: (active: boolean) => void,
		private readonly onRevoked: () => void,
		private readonly canRetire: () => boolean,
		private readonly onSynced?: () => void,
	) {
		const name = matrixOwnerLock(deviceId);
		this.channel = new BroadcastChannel(name);
		this.channel.onmessage = ({ data }: MessageEvent<Envelope>) => {
			if (!data || (data.to && data.to !== this.id)) return;
			void this.receive(data);
		};
		this.election = navigator.locks
			.request(name, { signal: this.stop.signal }, async () => {
				if (this.stop.signal.aborted) return;
				this.select(this.id);
				this.onOwner(true);
				await this.post({ type: 'changed' });
				await this.release.promise;
			})
			.catch(() => {
				if (!this.stop.signal.aborted) void this.close();
			});
		this.discover();
	}

	get isOwner() {
		return !this.stop.signal.aborted && this.id === this.leader;
	}

	synced() {
		if (this.isOwner) void this.post({ type: 'synced' });
	}

	// A delayed ownership announcement cannot reinstate a former leader.
	private discover() {
		if (this.leader) {
			this.pending?.reject(changed());
			this.leader = undefined;
			this.ready = Promise.withResolvers<void>();
		}
		void this.post({ type: 'discover', seq: ++this.seq }).catch(() => this.close());
	}

	private select(id: string) {
		if (this.leader !== id) this.pending?.reject(changed());
		this.leader = id;
		this.ready.resolve();
	}

	private async post(message: Message, to?: string) {
		const iv = crypto.getRandomValues(new Uint8Array(12));
		const ciphertext = await crypto.subtle.encrypt(algorithm(this.id, to, iv), await this.key, serialize(message));
		if (!this.stop.signal.aborted || message.type === 'revoked') this.channel.postMessage({ from: this.id, to, iv, ciphertext });
	}

	private async receive({ from, to, iv, ciphertext }: Envelope) {
		let message: Message;
		try {
			message = deserialize(await crypto.subtle.decrypt(algorithm(from, to, iv), await this.key, ciphertext));
		} catch {
			// The channel is open to other same-origin contexts. Only authenticated messages may affect the session.
			return;
		}
		if (this.stop.signal.aborted) return;
		switch (message.type) {
			case 'changed':
				if (!this.isOwner && this.leader !== from) this.discover();
				break;
			case 'discover':
				if (this.isOwner) await this.post({ type: 'owner', seq: message.seq }, from);
				break;
			case 'owner':
				if (!this.leader && message.seq === this.seq) this.select(from);
				break;
			case 'synced':
				if (!this.isOwner) this.onSynced?.();
				break;
			case 'revoked':
				this.onRevoked();
				break;
			case 'call':
				if (!this.isOwner || message.seq <= (this.seen.get(from) ?? 0)) return;
				this.seen.set(from, message.seq);
				await this.answer(from, message);
				break;
			case 'reply':
				if (this.leader !== from || this.pending?.seq !== message.seq) return;
				if (!message.error) this.pending.resolve(message.value);
				else if (message.error === 'identity') this.pending.reject(new MatrixIdentityChangedError());
				else if (message.error === 'local-keys') this.pending.reject(new MatrixLocalKeysError());
				else if (message.error === 'directory') this.pending.reject(new MatrixDirectoryUnavailableError());
				else if (message.error === 'room-key-denied') this.pending.reject(new MatrixRoomKeyDeniedError());
				else if (message.error === 'missing') this.pending.reject(new MissingRoomKeyError(message.reason));
				else this.pending.reject(new Error(message.message));
		}
	}

	private async answer(from: string, { seq, context, method, args }: Call) {
		const reply: Reply = { type: 'reply', seq };
		try {
			if (!Object.hasOwn(methods, method)) throw new Error('Invalid Matrix device method');
			reply.value = await this.execute(context, (device) => {
				const result = Reflect.apply(
					device[method],
					device,
					args.map((arg) => arg ?? undefined),
				) as Promise<unknown>;
				// Only the owner has the current opt-in and one reporting window for all tabs.
				if (method !== 'decrypt' || args[2] !== false) return result;
				return result.catch((error) => {
					if (this.isOwner) reportMatrixFailure('decryptFailed');
					throw error;
				});
			});
		} catch (error) {
			reply.error = 'other';
			if (error instanceof MatrixIdentityChangedError) reply.error = 'identity';
			if (error instanceof MatrixLocalKeysError) reply.error = 'local-keys';
			if (error instanceof MatrixDirectoryUnavailableError) reply.error = 'directory';
			if (error instanceof MatrixRoomKeyDeniedError) reply.error = 'room-key-denied';
			if (error instanceof MissingRoomKeyError) {
				reply.error = 'missing';
				reply.reason = error.reason;
			}
			reply.message = error instanceof Error ? error.message : 'Matrix device request failed';
		}
		await this.post(reply, from);
	}

	private execute<T>(context: DeviceContext, operation: Operation<T>): Promise<T> {
		const result = this.queue.then(async () => {
			if (!this.isOwner) throw ended();
			if (context.deviceId !== this.deviceId || (this.account && context.userId !== this.account.userId)) {
				throw new Error('Matrix identity changed');
			}
			this.account ??= { userId: context.userId, deviceId: this.deviceId };
			const { account } = this;
			this.context = context;
			try {
				this.device ??= await this.open(context, () => this.context ?? account);
				if (!this.isOwner) throw ended();
				const value = await operation(this.device);
				if (!this.isOwner) throw ended();
				return value;
			} finally {
				this.context = undefined;
			}
		});
		this.queue = result.then(
			() => undefined,
			() => undefined,
		);
		return result;
	}

	private async remote<T>(leader: string, context: DeviceContext, operation: Operation<T>): Promise<T> {
		let tail = Promise.resolve();
		const call = async (method: keyof MatrixDevice, args: unknown[]) => {
			if (this.stop.signal.aborted) throw ended();
			if (this.leader !== leader) throw changed();
			const seq = ++this.seq;
			const reply = Promise.withResolvers<unknown>();
			this.pending = { seq, resolve: reply.resolve, reject: reply.reject };
			const timer = setTimeout(() => reply.reject(new Error('Matrix device request timed out')), 120_000);
			try {
				void this.post({ type: 'call', seq, context, method, args }, leader).catch(reply.reject);
				return await reply.promise;
			} finally {
				clearTimeout(timer);
				this.pending = undefined;
			}
		};
		const proxy = new Proxy({} as MatrixDevice, {
			get: (_, method: keyof MatrixDevice) => {
				if (!Object.hasOwn(methods, method)) return undefined;
				return (...args: unknown[]) => {
					const result = tail.then(() => call(method, args));
					tail = result.then(
						() => undefined,
						() => undefined,
					);
					return result;
				};
			},
		});
		try {
			const value = await operation(proxy);
			if (this.stop.signal.aborted) throw ended();
			if (this.leader !== leader) throw changed();
			return value;
		} finally {
			await tail;
		}
	}

	// Hold the operation lock across every call in the callback, including follower round trips.
	run<T>(context: DeviceContext, operation: Operation<T>): Promise<T> {
		return navigator.locks.request(`rc-matrix:run:${this.deviceId}`, { signal: this.stop.signal }, async () => {
			while (!this.leader && !this.stop.signal.aborted) await this.ready.promise;
			if (this.stop.signal.aborted || !this.leader) throw ended();
			return this.isOwner ? this.execute(context, operation) : this.remote(this.leader, context, operation);
		});
	}

	close(revoked = false, notify = false): Promise<void> {
		this.closing ??= this.shutdown(revoked, notify);
		return this.closing;
	}

	private async shutdown(revoked: boolean, notify: boolean) {
		const owner = this.isOwner;
		this.stop.abort();
		this.ready.resolve();
		this.pending?.reject(ended());
		if (owner) this.onOwner(false);
		try {
			const retire = notify && this.canRetire() ? this.post({ type: 'revoked' }) : undefined;
			const dispose = this.queue.then(() => this.device?.close(revoked && this.canRetire()));
			const [notification, disposal] = await Promise.allSettled([retire, dispose]);
			if (disposal.status === 'rejected') throw disposal.reason;
			if (notification.status === 'rejected') throw notification.reason;
		} finally {
			this.channel.close();
			this.release.resolve();
			await this.election;
		}
	}
}

export class MatrixOwner {
	private readonly login = getMatrixStorage().getLiveLoginToken();

	private readonly key: Promise<CryptoKey>;

	private contender?: Contender;

	private offRenewal?: () => void;

	private closing?: Promise<void>;

	constructor(
		private readonly deviceId: string,
		private readonly open: Open,
		private readonly onOwner: (active: boolean) => void,
		private readonly onSynced?: () => void,
	) {
		if (!this.login) throw ended();
		if (!navigator.locks || !window.BroadcastChannel || !crypto.subtle || !crypto.randomUUID || !Promise.withResolvers) {
			throw new Error('Matrix device requires secure cross-tab coordination');
		}
		this.key = channelKey(this.login, deviceId);
		this.join();
		window.addEventListener('pagehide', this.hide);
		window.addEventListener('pageshow', this.show);
	}

	// A stale tab can finish draining its queue after the same Rust device has a new login.
	private readonly canRetire = () => {
		const token = getMatrixStorage().get('LOGIN_TOKEN');
		if (token && token !== this.login) return false;
		const device = getMatrixStorage().get('MATRIX_DEVICE');
		return !device || !isMatrixLoginParked(device);
	};

	private join() {
		this.contender = new Contender(
			this.deviceId,
			this.key,
			this.open,
			this.onOwner,
			() => void this.leave(true, false),
			this.canRetire,
			this.onSynced,
		);
	}

	private readonly hide = ({ persisted }: PageTransitionEvent) => {
		this.stopWaiting();
		if (!persisted) {
			void this.close();
			return;
		}
		void this.contender?.close();
		this.contender = undefined;
	};

	private stopWaiting() {
		this.offRenewal?.();
		this.offRenewal = undefined;
	}

	// Another tab can renew this login just after pageshow without changing the user or token.
	private readonly rejoin = () => {
		if (this.login === getMatrixStorage().getLiveLoginToken()) {
			this.stopWaiting();
			this.join();
		} else if (this.login === getMatrixStorage().get('LOGIN_TOKEN')) {
			this.offRenewal ??= getMatrixStorage().subscribe(this.rejoin);
		} else {
			this.stopWaiting();
		}
	};

	private readonly show = ({ persisted }: PageTransitionEvent) => {
		if (!persisted || this.contender || this.offRenewal) return;
		this.rejoin();
	};

	get isOwner() {
		return this.contender?.isOwner ?? false;
	}

	synced() {
		this.contender?.synced();
	}

	async run<T>(context: DeviceContext, operation: Operation<T>): Promise<T> {
		if (!this.contender || this.login !== getMatrixStorage().getLiveLoginToken()) throw ended();
		const value = await this.contender.run(context, operation);
		if (this.login !== getMatrixStorage().getLiveLoginToken()) throw ended();
		return value;
	}

	close(revoked = false): Promise<void> {
		return this.leave(revoked, revoked);
	}

	private leave(revoked: boolean, notify: boolean) {
		this.stopWaiting();
		window.removeEventListener('pagehide', this.hide);
		window.removeEventListener('pageshow', this.show);
		this.closing ??= this.contender?.close(revoked, notify) ?? Promise.resolve();
		this.contender = undefined;
		return this.closing;
	}
}
