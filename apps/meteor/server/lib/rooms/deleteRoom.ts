import { Room } from '@rocket.chat/core-services';
import { Messages, Rooms } from '@rocket.chat/models';

import { callbacks } from '../callbacks';
import { FileUpload } from '../media/file-upload';
import { notifyOnRoomChangedById, notifyOnSubscriptionChanged } from '../notifyListener';

export const deleteRoom = async function (rid: string): Promise<void> {
	await FileUpload.removeFilesByRoomId(rid);

	await callbacks.run('beforeDeleteRoom', rid);

	await Messages.removeByRoomId(rid);

	await Room.removeRoomSubscriptions(rid, {
		async onTrash(doc) {
			void notifyOnSubscriptionChanged(doc, 'removed');
		},
	});

	await FileUpload.getStore('Avatars').deleteByRoomId(rid);

	await callbacks.run('afterDeleteRoom', rid);

	const { deletedCount } = await Rooms.removeById(rid);
	if (deletedCount) {
		void notifyOnRoomChangedById(rid, 'removed');
	}
};
