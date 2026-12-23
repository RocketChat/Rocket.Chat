import type { IMethodConnection } from '@rocket.chat/core-typings';

import type { ErrorHandler } from './loginHooks.js';
import { watchLoginToken } from './loginTokenWatchers.js';

type ConnectionEntry = { token?: string; watcher?: { stop(): void }; armCount: number };

const connections = new Map<string, ConnectionEntry>();

const register = (connectionId: string): ConnectionEntry => {
	let entry = connections.get(connectionId);
	if (!entry) {
		entry = { armCount: 0 };
		connections.set(connectionId, entry);
	}
	return entry;
};

export const registerConnection = (connection: Pick<IMethodConnection, 'id'>): void => void register(connection.id);

/**
 * Gives the connection the token of the call it is running, without watching that token.
 */
export const seedConnectionLoginToken = (connection: Pick<IMethodConnection, 'id'>, hashedToken?: string): void => {
	register(connection.id).token = hashedToken;
};

export const getConnectionLoginToken = (connectionId: string): string | undefined => connections.get(connectionId)?.token;

export const stopConnectionLoginTokenWatcher = (connectionId: string): void => {
	const entry = connections.get(connectionId);
	if (!entry) {
		return;
	}
	entry.armCount++;
	entry.watcher?.stop();
	delete entry.watcher;
};

/**
 * Logs the connection in with the token, or out with `null`, closing it once the user no longer holds the token.
 */
export const setConnectionLoginToken = (
	userId: string | null | undefined,
	connection: Pick<IMethodConnection, 'id'> & { close(): void },
	hashedToken: string | null,
	onError: ErrorHandler,
): void => {
	const entry = connections.get(connection.id);
	if (!entry) {
		return;
	}

	stopConnectionLoginTokenWatcher(connection.id);
	entry.token = hashedToken ?? undefined;
	const armCount = ++entry.armCount;
	if (!hashedToken) {
		return;
	}

	const isCurrent = () => connections.get(connection.id) === entry && entry.armCount === armCount;
	setImmediate(async () => {
		if (!isCurrent()) {
			return;
		}
		try {
			const watcher = await watchLoginToken(userId, hashedToken, () => isCurrent() && connection.close());
			if (!isCurrent()) {
				watcher.stop();
				return;
			}
			entry.watcher = watcher;
		} catch (error) {
			onError('Exception in defer callback', error);
		}
	});
};

export const releaseConnection = (connectionId: string): void => {
	stopConnectionLoginTokenWatcher(connectionId);
	connections.delete(connectionId);
};
