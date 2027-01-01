import type { IUser } from '@rocket.chat/core-typings';
import { LivechatRooms } from '@rocket.chat/models';

import { settings } from '../../settings';
import { callbacks } from '../callbacks';
import { i18n } from '../i18n';
import { closeRoom } from './closeRoom';
import { livechatLogger } from './logger';

type SubscribedRooms = {
	rid: string;
	t: string;
};

export const closeOmnichannelConversations = async (
	user: IUser,
	subscribedRooms: SubscribedRooms[],
	executedBy?: string,
): Promise<void> => {
	const extraQuery = await callbacks.run('livechat.applyRoomRestrictions', {}, { userId: executedBy });
	const roomsInfo = LivechatRooms.findByIds(
		subscribedRooms.map(({ rid }) => rid),
		{},
		extraQuery,
	);
	const language = settings.get<string>('Language') || 'en';
	const comment = i18n.t('Agent_deactivated', { lng: language });

	const promises: Promise<void>[] = [];
	await roomsInfo.forEach((room) => {
		promises.push(
			closeRoom({ user, room, comment }).catch((err) => {
				livechatLogger.error({ msg: 'Failed to close the conversation of an agent', roomId: room._id, err });
			}),
		);
	});

	await Promise.all(promises);
};
