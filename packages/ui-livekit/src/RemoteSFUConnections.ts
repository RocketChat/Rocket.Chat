import { Room, RoomEvent } from 'livekit-client';

import type { RemoteSFU, RemoteSFUConnection } from './callConnections.js';

export type RemoteSFUCredentials = { serverUrl: string; token: string };

/**
 * How long to wait before asking an SFU again. A call being set up on both sides can refuse the first token, and a
 * refusal is otherwise only retried when the set of SFUs changes, which may never happen.
 */
const RETRY_DELAYS_MS = [1_000, 3_000];

/**
 * The subscribe-only connections a federated call holds to other homeservers' SFUs: one per SFU that has members in
 * the call, opened when it first appears and closed once it is no longer wanted. Nothing is ever published on them.
 */
export class RemoteSFUConnections {
	private connections: readonly RemoteSFUConnection[] = [];

	private readonly listeners = new Set<() => void>();

	constructor(
		private readonly createRoom: () => Room = () => new Room(),
		private readonly retryDelaysMs: readonly number[] = RETRY_DELAYS_MS,
	) {}

	/**
	 * Connects to every SFU in `wanted` not connected yet, with credentials asked for as it appears, and disconnects
	 * from those no longer in it. One that still fails after the retries is dropped and reported, so it is asked again
	 * when `wanted` next changes.
	 */
	sync(
		wanted: readonly RemoteSFU[],
		credentialsFor: (sfu: RemoteSFU) => Promise<RemoteSFUCredentials>,
		onError: (error: unknown) => void,
	): void {
		const wantedKeys = new Set(wanted.map(({ key }) => key));
		const kept = this.connections.filter(({ sfu }) => wantedKeys.has(sfu.key));
		const dropped = this.connections.filter((connection) => !kept.includes(connection));

		const keptKeys = new Set(kept.map(({ sfu }) => sfu.key));
		const opened = wanted.filter(({ key }) => !keptKeys.has(key)).map((sfu) => this.open(sfu, credentialsFor, onError));

		if (opened.length > 0 || dropped.length > 0) {
			this.update([...kept, ...opened]);
		}
		// Forgotten before they are closed, so that closing them is not taken for losing them.
		dropped.forEach(({ room }) => void room.disconnect());
	}

	close(): void {
		const closed = this.connections;
		this.update([]);
		closed.forEach(({ room }) => void room.disconnect());
	}

	readonly subscribe = (listener: () => void): (() => void) => {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	};

	readonly getSnapshot = (): readonly RemoteSFUConnection[] => this.connections;

	private open(
		sfu: RemoteSFU,
		credentialsFor: (sfu: RemoteSFU) => Promise<RemoteSFUCredentials>,
		onError: (error: unknown) => void,
	): RemoteSFUConnection {
		const connection = { sfu, room: this.createRoom() };
		const isOpen = () => this.connections.includes(connection);

		const connect = async (): Promise<void> => {
			for (let attempt = 0; ; attempt++) {
				try {
					const { serverUrl, token } = await credentialsFor(sfu);
					if (isOpen()) {
						await connection.room.connect(serverUrl, token);
						// LiveKit gave up on the connection: an SFU still wanted is opened afresh.
						connection.room.once(RoomEvent.Disconnected, () => this.reopen(connection, credentialsFor, onError));
					}
					return;
				} catch (error) {
					const delay = this.retryDelaysMs[attempt];
					if (!isOpen() || delay === undefined) {
						throw error;
					}
					await new Promise((resolve) => setTimeout(resolve, delay));
					if (!isOpen()) {
						return;
					}
				}
			}
		};

		connect().catch((error: unknown) => {
			// A connection closed on purpose fails its pending connect; that is not worth reporting.
			if (!isOpen()) {
				return;
			}
			this.update(this.connections.filter((other) => other !== connection));
			void connection.room.disconnect();
			onError(error);
		});

		return connection;
	}

	/** Only a connection still on record is opened again: one dropped or closed on purpose is gone for good. */
	private reopen(
		connection: RemoteSFUConnection,
		credentialsFor: (sfu: RemoteSFU) => Promise<RemoteSFUCredentials>,
		onError: (error: unknown) => void,
	): void {
		if (!this.connections.includes(connection)) {
			return;
		}

		this.update(this.connections.map((other) => (other === connection ? this.open(connection.sfu, credentialsFor, onError) : other)));
	}

	private update(connections: readonly RemoteSFUConnection[]): void {
		this.connections = connections;
		this.listeners.forEach((listener) => listener());
	}
}
