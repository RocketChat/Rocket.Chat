import type { IMessage, IRoom, MessageTypesValues } from '@rocket.chat/core-typings';
import { Messages } from '@rocket.chat/models';

import { settings } from '../../../settings/cached';
import { notifyOnMessageChange } from '../../notifyListener';
import { expandSystemMessageOptions, shouldHideSystemMessage } from '../../systemMessage/hideSystemMessage';

type DiscussionRoom = Pick<IRoom, '_id' | 'msgs' | 'lm' | 'sysMes'>;

/**
 * `rm` is excluded from the discount because it's already discounted when the message is deleted.
 */
export const expandHiddenSystemMessageTypes = (types: unknown): Set<MessageTypesValues> => {
	const expanded = expandSystemMessageOptions(Array.isArray(types) ? (types as MessageTypesValues[]) : []);
	expanded.delete('rm');

	return expanded;
};

const getRawHiddenTypes = (room: Pick<IRoom, 'sysMes'>): MessageTypesValues[] => {
	const globalHiddenTypes = settings.get<MessageTypesValues[]>('Hide_System_Messages');

	return [...(Array.isArray(globalHiddenTypes) ? globalHiddenTypes : []), ...(Array.isArray(room.sysMes) ? room.sysMes : [])];
};

const getDiscussionMessagesCount = async (room: DiscussionRoom): Promise<number> => {
	const hiddenMessageTypes = [...expandHiddenSystemMessageTypes(getRawHiddenTypes(room))];

	if (!hiddenMessageTypes.length) {
		return room.msgs;
	}

	const hiddenMessagesCount = await Messages.countVisibleByRoomIdContainingTypes(room._id, hiddenMessageTypes);

	return Math.max(room.msgs - hiddenMessagesCount, 0);
};

const notifyParentMessage = (parentMessage: IMessage | null): void => {
	if (!parentMessage) {
		return;
	}

	void notifyOnMessageChange({
		id: parentMessage._id,
		data: parentMessage,
	});
};

export const updateAndNotifyParentRoomWithParentMessage = async (room: DiscussionRoom): Promise<void> => {
	const msgs = await getDiscussionMessagesCount(room);

	notifyParentMessage(await Messages.refreshDiscussionMetadata({ ...room, msgs }));
};

export const incrementAndNotifyParentRoomWithParentMessage = async (
	room: Pick<IRoom, '_id' | 'lm' | 'sysMes'>,
	messageType: IMessage['t'],
	countDelta: number,
): Promise<void> => {
	const isHidden = !!messageType && shouldHideSystemMessage(messageType, getRawHiddenTypes(room));

	notifyParentMessage(await Messages.incDiscussionMetadata(room, isHidden ? 0 : countDelta));
};

export const renameDiscussionCardAndNotify = async (drid: IRoom['_id'], name: string): Promise<void> => {
	notifyParentMessage(await Messages.setDiscussionCardNameByDiscussionId(drid, name));
};
