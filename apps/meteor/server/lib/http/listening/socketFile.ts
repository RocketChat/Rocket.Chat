import type { EventEmitter } from 'node:events';
import fs from 'node:fs';
import type { Server } from 'node:http';
import { userInfo } from 'node:os';

import { findGroupId } from './groupId';
import { removeSocketFileOnSignals } from './meteorCompat/removeSocketFileOnSignals';
import { skipGroupChangeWhenDenied } from './meteorCompat/socketGroupPermission';

const isMissing = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === 'ENOENT';

// names PORT although the path comes from UNIX_SOCKET_PATH: the text is kept verbatim to match Meteor's webapp
const notASocketFileMessage = (socketPath: string): string =>
	`An existing file was found at "${socketPath}" and it is not a socket file. Please confirm PORT is pointing to valid and un-used socket file path.`;

/**
 * Removes the socket file a previous run left at `socketPath`, which would keep the server from listening there.
 * Refuses to remove anything that is not a socket.
 */
export const removeStaleSocketFile = (socketPath: string): void => {
	try {
		if (!fs.statSync(socketPath).isSocket()) {
			throw new Error(notASocketFileMessage(socketPath));
		}
		fs.unlinkSync(socketPath);
	} catch (error) {
		if (!isMissing(error)) {
			throw error;
		}
	}
};

/**
 * Removes the socket file at `socketPath`, logging instead of throwing when it cannot.
 */
export const removeSocketFile = (socketPath: string): void => {
	try {
		fs.unlinkSync(socketPath);
	} catch (error) {
		if (!isMissing(error)) {
			console.error(`Could not remove the socket file at "${socketPath}":`, error);
		}
	}
};

/**
 * Removes the socket file when the process exits, so the next run does not find it.
 */
export const removeSocketFileOnExit = (socketPath: string, processEvents: EventEmitter = process): void => {
	processEvents.on('exit', () => removeSocketFile(socketPath));
};

const applyPermissions = (socketPath: string, permissions: string): void => {
	if (!/^[0-7]{3}$/.test(permissions)) {
		throw new Error('Invalid UNIX_SOCKET_PERMISSIONS specified');
	}
	fs.chmodSync(socketPath, parseInt(permissions, 8));
};

const applyGroup = (socketPath: string, groupName: string): void => {
	const gid = findGroupId(groupName);
	if (gid === undefined) {
		throw new Error('Invalid UNIX_SOCKET_GROUP name specified');
	}
	skipGroupChangeWhenDenied(groupName, () => fs.chownSync(socketPath, userInfo().uid, gid));
};

/**
 * Makes `server` listen on the unix socket file at `socketPath`, with the mode in `UNIX_SOCKET_PERMISSIONS` and the
 * group in `UNIX_SOCKET_GROUP`.
 */
export const listenOnSocketFile = (server: Server, socketPath: string, env: NodeJS.ProcessEnv, onListening: () => void): void => {
	removeStaleSocketFile(socketPath);
	server.listen({ path: socketPath }, onListening);

	// mode and group are checked only once listening, and before the removal is registered, to match Meteor's webapp
	const permissions = (env.UNIX_SOCKET_PERMISSIONS || '').trim();
	if (permissions) {
		applyPermissions(socketPath, permissions);
	}

	const groupName = (env.UNIX_SOCKET_GROUP || '').trim();
	if (groupName) {
		applyGroup(socketPath, groupName);
	}

	removeSocketFileOnExit(socketPath);
	removeSocketFileOnSignals(() => removeSocketFile(socketPath));
};
