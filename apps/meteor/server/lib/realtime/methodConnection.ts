import type { IMethodConnection } from '@rocket.chat/core-typings';
import type { Session } from '@rocket.chat/ddp-server';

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
			clientAddress: session.connection.clientAddress ?? '',
			httpHeaders: session.connection.httpHeaders,
		};
		connections.set(session, connection);
	}
	return connection;
};
