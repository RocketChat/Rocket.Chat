import { Message } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import { Subscriptions, Rooms, Users } from '@rocket.chat/models';

import { filterDefaultChannelsForUser } from './filterDefaultChannelsForUser';
import { getDefaultChannels } from './getDefaultChannels';
import { callbacks } from '../callbacks';
import { getSubscriptionAutotranslateDefaultConfig } from '../getSubscriptionAutotranslateDefaultConfig';
import { notifyOnSubscriptionChangedById } from '../notifyListener';
import { getDefaultSubscriptionPref } from '../utils/lib/getDefaultSubscriptionPref';

export const addUserToDefaultChannels = async function (user: IUser, silenced?: boolean): Promise<void> {
	await callbacks.run('beforeJoinDefaultChannels', user);
	const defaultRooms = await filterDefaultChannelsForUser(await getDefaultChannels(), user, { refreshUserAttributes: true });

	for (const room of defaultRooms) {
		if (!(await Subscriptions.findOneByRoomIdAndUserId(room._id, user._id, { projection: { _id: 1 } }))) {
			const autoTranslateConfig = getSubscriptionAutotranslateDefaultConfig(user);

			// Add a subscription to this user
			const { insertedId } = await Subscriptions.createWithRoomAndUser(room, user, {
				ts: new Date(),
				open: true,
				alert: true,
				unread: 1,
				userMentions: 1,
				groupMentions: 0,
				...(room.favorite && { f: true }),
				...autoTranslateConfig,
				...getDefaultSubscriptionPref(user),
			});

			await Rooms.incUsersCountById(room._id, 1);
			if (!['d', 'l'].includes(room.t)) {
				await Users.addRoomByUserId(user._id, room._id);
			}

			if (insertedId) {
				void notifyOnSubscriptionChangedById(insertedId, 'inserted');
			}

			// Insert user joined message
			if (!silenced) {
				await Message.saveSystemMessage('uj', room._id, user.username || '', user);
			}
		}
	}
};
