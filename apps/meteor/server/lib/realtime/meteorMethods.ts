import { ClientSafeError, isClientSafeError } from '@rocket.chat/core-services';
import type { RemoteMethodCall } from '@rocket.chat/ddp-server';

import { invokeMethod } from '../methods/invokeMethod';
import { getMeteorConnection } from './meteorConnection';

// accounts-base still throws Meteor.Error, which the DDP server would otherwise hide behind a generic 500
export const toClientSafeError = (err: unknown): unknown => {
	if (err instanceof ClientSafeError || !isClientSafeError(err)) {
		return err;
	}
	return new ClientSafeError(err.error, err.reason, err.details);
};

/**
 * Runs a method registered with Meteor as the session's user.
 */
export const callMeteorMethod: RemoteMethodCall = async (session, method, params) => {
	try {
		return await invokeMethod(
			{ userId: session.userId, token: session.userToken, connection: getMeteorConnection(session) },
			method,
			params,
		);
	} catch (err) {
		throw toClientSafeError(err);
	}
};
