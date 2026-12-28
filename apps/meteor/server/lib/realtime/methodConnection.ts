import type { IMethodConnection } from '@rocket.chat/core-typings';
import type { Session } from '@rocket.chat/ddp-server';

import { reportException } from '../error-handler/reportException';
import { SystemLogger } from '../logger/system';

const connections = new WeakMap<Session, IMethodConnection>();

/**
 * The session as methods and login hooks see a connection, the same object for the session's whole life.
 */
export const getMethodConnection = (session: Session): IMethodConnection => {
	let connection = connections.get(session);
	if (!connection) {
		connection = {
			id: session.connection.id,
			close: () => session.ws.close(),
			onClose: (fn: () => void | Promise<void>) => {
				const callback = async () => {
					try {
						await fn();
					} catch (err) {
						SystemLogger.error({ msg: 'Exception in connection onClose callback', err });
						reportException('Exception in connection onClose callback', err);
					}
				};
				// a callback registered after the close still runs
				if (session.ws.readyState === session.ws.CLOSED) {
					setImmediate(callback);
					return;
				}
				session.connection.onClose(callback);
			},
			clientAddress: session.connection.clientAddress ?? '',
			httpHeaders: session.connection.httpHeaders,
		};
		connections.set(session, connection);
	}
	return connection;
};
