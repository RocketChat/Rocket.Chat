import type { EventEmitter } from 'node:events';

/**
 * Also runs `removeSocketFile` on `SIGINT`, `SIGHUP` and `SIGTERM`, even though the process keeps running on `SIGHUP`.
 * Kept to match Meteor's webapp.
 */
export const removeSocketFileOnSignals = (removeSocketFile: () => void, processEvents: EventEmitter = process): void => {
	for (const signal of ['SIGINT', 'SIGHUP', 'SIGTERM']) {
		processEvents.on(signal, removeSocketFile);
	}
};
