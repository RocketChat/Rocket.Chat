import {
	Server,
	encodeAdded,
	registerAccountMethods,
	registerAutoupdatePublication,
	registerLoginServiceConfigurationPublication,
	registerPresenceMethods,
} from '@rocket.chat/ddp-server';
import { Users } from '@rocket.chat/models';

import { SystemLogger } from '../logger/system';
import { limitMethodPerUser } from '../rateLimiting/ddpRateLimiter';
import { checkDdpRateLimit } from '../utils/checkDdpRateLimit';
import { getBaseUserFields } from '../utils/functions/getBaseUserFields';
import { callMeteorMethod } from './meteorMethods';
import { sessionAccounts } from './sessionAccounts';
import { connectionTokens, lifecycle } from './sessions';

/**
 * The DDP server behind this process's websocket. Methods it doesn't implement run through the app's method registry,
 * and every method call and subscription to a publication it serves counts against the DDP rate limits.
 */
export const ddpServer = new Server(callMeteorMethod, (session, type, name) =>
	checkDdpRateLimit({
		userId: session.userId,
		clientAddress: session.connection.clientAddress ?? '',
		type,
		name,
		connectionId: session.connection.id,
	}),
);

export const meteorCollections = {
	loginServices: registerLoginServiceConfigurationPublication(ddpServer),
	clientVersions: registerAutoupdatePublication(ddpServer),
};

registerAccountMethods(ddpServer, lifecycle, sessionAccounts);
registerPresenceMethods(ddpServer);

if (process.env.TEST_MODE !== 'true' && process.env.TEST_MODE !== 'api') {
	limitMethodPerUser('setUserStatus', 1, 1000);
}

lifecycle.on('connected', ({ connection }) => connectionTokens.register(connection));
lifecycle.on('disconnected', ({ connection }) => connectionTokens.release(connection.id));

// a status read at login may predate it, so it is left out as Meteor's publication does
const { status: _status, ...userProjection } = getBaseUserFields(true);

// stands in for Meteor's default publication, which sends a client its own user once it logs in
lifecycle.on('loggedIn', async (session) => {
	const { userId } = session;
	if (!userId) {
		return;
	}
	try {
		const user = await Users.findOneById(userId, { projection: userProjection });
		if (!user) {
			return;
		}
		// after the login result, which is already queued
		setImmediate(() => session.send(encodeAdded('users', userId, user)));
	} catch (err) {
		SystemLogger.error({ msg: 'Could not send a session its own user', err });
	}
});
