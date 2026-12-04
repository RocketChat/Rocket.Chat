import type { IUser, MessageReader } from '@rocket.chat/core-typings';
import { makeFunction } from '@rocket.chat/patch-injection';

import { settings } from '../../settings/cached';

/**
 * Whom a user's message queries read for. Without a security policy ever activated no message carries a label, so
 * readers are unrestricted. Otherwise CE can evaluate no clearance, so a reader sees only unlabelled messages; so does
 * someone reading without signing in.
 */
export const getMessageReader = makeFunction(async (_userId: IUser['_id'] | undefined): Promise<MessageReader> =>
	settings.get<boolean>('ABAC_Security_Labels_In_Use') ? [] : 'unrestricted',
);
