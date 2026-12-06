import type { EventEmitter } from 'node:events';
import { constants } from 'node:os';

/**
 * Removes the socket before exiting with Node's default status for SIGINT or SIGTERM.
 * SIGHUP leaves the server running.
 */
export const removeSocketFileOnSignals = (
	removeSocketFile: () => void,
	processEvents: EventEmitter = process,
	exit: (code: number) => void = process.exit,
): void => {
	for (const signal of ['SIGINT', 'SIGTERM'] as const) {
		processEvents.on(signal, () => {
			removeSocketFile();
			exit(128 + constants.signals[signal]);
		});
	}
};
