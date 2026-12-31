import type { EventEmitter } from 'node:events';

/**
 * Also runs `removeSocketFile` on `SIGINT` and `SIGTERM`, kept to match Meteor's webapp; not on `SIGHUP`, after which
 * the process keeps running.
 */
export const removeSocketFileOnSignals = (removeSocketFile: () => void, processEvents: EventEmitter = process): void => {
	for (const signal of ['SIGINT', 'SIGTERM']) {
		processEvents.on(signal, removeSocketFile);
	}
};
