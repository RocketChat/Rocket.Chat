import type { IMethodConnection } from '@rocket.chat/core-typings';

type ConnectionEntry = { token?: string; watcher?: { stop(): void }; armCount: number };

type WatchLoginToken = (userId: string | null | undefined, hashedToken: string, onRemoved: () => void) => Promise<{ stop(): void }>;

/** The login token of each connection of this process, which closes a connection once `watchLoginToken` reports its token removed. */
export class ConnectionLoginTokens {
	private readonly connections = new Map<string, ConnectionEntry>();

	constructor(private readonly watchLoginToken: WatchLoginToken) {}

	register({ id }: Pick<IMethodConnection, 'id'>): void {
		this.getOrCreate(id);
	}

	/** Gives the connection the token of the call it is running, without watching that token. */
	seed({ id }: Pick<IMethodConnection, 'id'>, hashedToken?: string): void {
		this.getOrCreate(id).token = hashedToken;
	}

	get(connectionId: string): string | undefined {
		return this.connections.get(connectionId)?.token;
	}

	private stopWatcher(connectionId: string): void {
		const entry = this.connections.get(connectionId);
		if (!entry) {
			return;
		}
		entry.armCount++;
		entry.watcher?.stop();
		delete entry.watcher;
	}

	/** Logs the connection in with the token, or out with `null`, closing it once the user no longer holds the token. */
	set(
		userId: string | null | undefined,
		connection: Pick<IMethodConnection, 'id'> & { close(): void },
		hashedToken: string | null,
		onError: (message: string, error: unknown) => void,
	): void {
		const entry = this.connections.get(connection.id);
		if (!entry) {
			return;
		}

		this.stopWatcher(connection.id);
		entry.token = hashedToken ?? undefined;
		const armCount = ++entry.armCount;
		if (!hashedToken) {
			return;
		}

		const isCurrent = () => this.connections.get(connection.id) === entry && entry.armCount === armCount;
		setImmediate(async () => {
			if (!isCurrent()) {
				return;
			}
			try {
				const watcher = await this.watchLoginToken(userId, hashedToken, () => isCurrent() && connection.close());
				if (!isCurrent()) {
					watcher.stop();
					return;
				}
				entry.watcher = watcher;
			} catch (error) {
				onError('Exception in defer callback', error);
			}
		});
	}

	release(connectionId: string): void {
		this.stopWatcher(connectionId);
		this.connections.delete(connectionId);
	}

	private getOrCreate(connectionId: string): ConnectionEntry {
		let entry = this.connections.get(connectionId);
		if (!entry) {
			entry = { armCount: 0 };
			this.connections.set(connectionId, entry);
		}
		return entry;
	}
}
