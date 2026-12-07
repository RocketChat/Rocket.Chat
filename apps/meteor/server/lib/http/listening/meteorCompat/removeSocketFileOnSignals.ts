import type { EventEmitter } from 'node:events';
import { constants } from 'node:os';

/**
 * Removes the socket before exiting with Node's default status for SIGINT or SIGTERM.
 * Existing signal handlers retain ownership of shutdown. SIGHUP leaves the server running.
 */
export const removeSocketFileOnSignals = (
	removeSocketFile: () => void,
	processEvents: EventEmitter = process,
	exit: (code: number) => void = process.exit,
): void => {
	for (const signal of ['SIGINT', 'SIGTERM'] as const) {
		processEvents.prependListener(signal, () => {
			// Check before a once-listener can remove itself to begin asynchronous shutdown.
			const hasShutdownHandler = processEvents.listenerCount(signal) > 1;
			removeSocketFile();
			if (!hasShutdownHandler) {
				exit(128 + constants.signals[signal]);
			}
		});
	}
};
