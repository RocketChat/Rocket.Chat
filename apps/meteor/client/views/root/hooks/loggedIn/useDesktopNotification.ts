import type { INotificationDesktop } from '@rocket.chat/core-typings';
import { UserStatus } from '@rocket.chat/core-typings';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useE2EE, useUser } from '@rocket.chat/ui-contexts';

import { useNotification } from '../../../../hooks/notification/useNotification';
import { RoomManager } from '../../../../lib/RoomManager';
import { getAvatarAsPng } from '../../../../lib/utils/getAvatarAsPng';

export const useDesktopNotification = () => {
	const user = useUser();
	const { getRoom } = useE2EE();
	const notify = useNotification();

	const notifyDesktop = useStableCallback(async (notification: INotificationDesktop) => {
		if (
			notification.payload.rid === RoomManager.opened &&
			(typeof window.document.hasFocus === 'function' ? window.document.hasFocus() : undefined)
		) {
			return;
		}
		if (user?.status === UserStatus.BUSY) {
			return;
		}

		const { message } = notification.payload;

		if (message.t === 'e2e' && message.content) {
			const e2eRoom = await getRoom(notification.payload.rid);
			if (e2eRoom) {
				const decrypted = await e2eRoom.decryptContent(message.content);
				// TODO(@cardoso): review backward compatibility
				notification.text = decrypted.msg ?? '';
			}
		}

		return getAvatarAsPng(notification.payload.sender?.username, (avatarAsPng) => {
			notification.icon = avatarAsPng;
			return notify(notification);
		});
	});

	return notifyDesktop;
};
