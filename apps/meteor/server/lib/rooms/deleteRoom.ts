import { Messages, Rooms, Subscriptions, Users } from '@rocket.chat/models';

import { callbacks } from '../callbacks';
import { FileUpload } from '../media/file-upload';
import { notifyOnRoomChangedById, notifyOnSubscriptionChanged } from '../notifyListener';

export const deleteRoom = async function (rid: string): Promise<void> {
	await FileUpload.removeFilesByRoomId(rid);

	await Messages.removeByRoomId(rid);

	await callbacks.run('beforeDeleteRoom', rid);

	const { deletedCount: deletedSubscriptions } = await Subscriptions.removeByRoomId(rid, {
		async onTrash(doc) {
			void notifyOnSubscriptionChanged(doc, 'removed');
		},
	});
	if (deletedSubscriptions) {
		await Rooms.incUsersCountByIds([rid], -deletedSubscriptions);
	}
	await Users.removeRoomByRoomId(rid);

	await FileUpload.getStore('Avatars').deleteByRoomId(rid);

	await callbacks.run('afterDeleteRoom', rid);

	const { deletedCount } = await Rooms.removeById(rid);
	if (deletedCount) {
		void notifyOnRoomChangedById(rid, 'removed');
	}
};
