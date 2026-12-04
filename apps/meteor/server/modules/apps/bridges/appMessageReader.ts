import type { MessageReader } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';

import { getMessageReader } from '../../../hooks/messages/messageReader';

/**
 * Whom an app reads messages as: its app user, so an app learns only what that user is cleared for.
 */
export const appMessageReader = async (appId: string): Promise<MessageReader> =>
	getMessageReader((await Users.findOneByAppId(appId, { projection: { _id: 1 } }))?._id);
