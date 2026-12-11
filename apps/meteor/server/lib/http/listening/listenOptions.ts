import type { ListenOptions as NodeListenOptions } from 'node:net';

import { clusterWorkerSocketPath } from './meteorCompat/clusterWorkerSocketPath';
import { portNumber } from './meteorCompat/portNumber';
import { isWindowsNamedPipe } from './meteorCompat/windowsNamedPipe';

// a random port, kept to match Meteor's webapp
const PORT_WHEN_UNSET = 0;
// IPv4 only, kept to match Meteor's webapp
const BIND_IP_WHEN_UNSET = '0.0.0.0';

export type ListenOptions = { socketFile: string } | NodeListenOptions;

/**
 * Where the server listens: the unix socket file at `UNIX_SOCKET_PATH`, or else `PORT` on `BIND_IP`.
 */
export const parseListenOptions = (env: NodeJS.ProcessEnv): ListenOptions => {
	if (env.UNIX_SOCKET_PATH) {
		return { socketFile: clusterWorkerSocketPath(env.UNIX_SOCKET_PATH, env) };
	}

	const host = env.BIND_IP || BIND_IP_WHEN_UNSET;
	if (!env.PORT) {
		return { port: PORT_WHEN_UNSET, host };
	}

	if (isWindowsNamedPipe(env.PORT)) {
		return { path: env.PORT };
	}

	const port = portNumber(env.PORT);
	if (Number.isNaN(port)) {
		throw new Error('Invalid PORT specified');
	}
	return { port, host };
};
