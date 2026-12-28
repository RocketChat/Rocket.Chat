import type { Session } from '@rocket.chat/ddp-server';
import { Meteor } from 'meteor/meteor';

import { reportException } from '../error-handler/reportException';
import { SystemLogger } from '../logger/system';
import { connectionTokens } from './sessions';

type MeteorConnection = Omit<Meteor.Connection, 'httpHeaders' | 'onClose'> & {
	httpHeaders: Session['connection']['httpHeaders'];
	onClose(fn: () => void | Promise<void>): void;
};

const connections = new WeakMap<Session, MeteorConnection>();

/**
 * The session as Meteor code sees a connection, the same object for the session's whole life.
 */
export const getMeteorConnection = (session: Session): MeteorConnection => {
	let connection = connections.get(session);
	if (!connection) {
		connection = {
			id: session.connection.id,
			close: () => session.ws.close(),
			onClose: (fn) => {
				const callback = async () => {
					try {
						await fn();
					} catch (err) {
						SystemLogger.error({ msg: 'Exception in connection onClose callback', err });
						reportException('Exception in connection onClose callback', err);
					}
				};
				// as in Meteor, a callback registered after the close still runs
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

/**
 * Runs the `Meteor.onConnection` callbacks for a session, as Meteor does for the sessions it serves itself.
 */
export const announceConnection = (session: Session): void => {
	const connection = getMeteorConnection(session);
	connectionTokens.register(connection);
	connection.onClose(() => connectionTokens.release(connection.id));
	Meteor.server.onConnectionHook.each((callback) => {
		callback(connection);
		return true;
	});
};
