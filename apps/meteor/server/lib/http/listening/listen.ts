import type { Server } from 'node:http';

import { parseListenOptions } from './listenOptions';
import { listenOnSocketFile } from './socketFile';

/**
 * Makes `server` listen where `env` says: `UNIX_SOCKET_PATH`, or else `PORT` and `BIND_IP`.
 */
export const listen = (server: Server, onListening: () => void, env: NodeJS.ProcessEnv = process.env): void => {
	const options = parseListenOptions(env);
	if ('socketFile' in options) {
		listenOnSocketFile(server, options.socketFile, env, onListening);
		return;
	}
	server.listen(options, onListening);
};
