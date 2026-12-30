import { ClientSafeError, isClientSafeError } from '@rocket.chat/core-services';
import type { RemoteMethodCall } from '@rocket.chat/ddp-server';

import { invokeMethod } from '../methods/invokeMethod';
import { getMethodConnection } from './methodConnection';

// The DDP server hides anything but a ClientSafeError behind a generic 500, even an error with its shape
export const toClientSafeError = (err: unknown): unknown => {
	if (err instanceof ClientSafeError || !isClientSafeError(err)) {
		return err;
	}
	return new ClientSafeError(err.error, err.reason, err.details);
};

/**
 * Runs a method the DDP server does not implement itself as the session's user.
 */
export const callMeteorMethod: RemoteMethodCall = async (session, method, params) => {
	try {
		return await invokeMethod(
			{ userId: session.userId, token: session.userToken, connection: getMethodConnection(session) },
			method,
			params,
		);
	} catch (err) {
		throw toClientSafeError(err);
	}
};
