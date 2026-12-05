import type { IMessage, IUser } from '@rocket.chat/core-typings';
import { isReadableBy } from '@rocket.chat/models';

import { getMessageReader } from '../../hooks/messages/messageReader';

/**
 * Whether a user may read a message, by its label. Actions on a message the user may not read answer as if it did
 * not exist.
 */
export const isMessageReadableBy = async (
	userId: IUser['_id'] | undefined,
	message: Partial<Pick<IMessage, 'securityLabel' | 'securityAccess'>>,
): Promise<boolean> => isReadableBy(message, await getMessageReader(userId));
