import type { Server } from 'node:http';

const IDLE_SOCKET_TIMEOUT_MS = 5_000;
const ANSWERING_SOCKET_TIMEOUT_MS = 120_000;

/**
 * Closes a socket after 5 seconds without data, but gives one with a request being answered 2 minutes, so the server
 * can stop promptly without cutting off long requests. Same values as Meteor's webapp.
 */
export const closeIdleSocketsQuickly = (server: Server): void => {
	server.setTimeout(IDLE_SOCKET_TIMEOUT_MS);
	server.on('request', (req, res) => {
		req.setTimeout(ANSWERING_SOCKET_TIMEOUT_MS);
		// ahead of Node's own listener, which detaches the socket from the response
		res.prependListener('finish', () => res.setTimeout(IDLE_SOCKET_TIMEOUT_MS));
	});
};
