import type { E2EEBlockReason } from '@rocket.chat/ddp-client/e2ee';
import { useE2EE } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import RoomBody from '../body/RoomBody';
import { useRoom } from '../contexts/RoomContext';
import { useE2EERoomStatus } from '../hooks/useE2EERoomStatus';
import type { RoomE2EENotAllowedProps } from './RoomE2EENotAllowed';
import RoomE2EENotAllowed from './RoomE2EENotAllowed';

const RoomE2EESetup = () => {
	const { t } = useTranslation();
	const room = useRoom();
	const { resolve } = useE2EE();
	const { blockedBy } = useE2EERoomStatus(room._id);

	if (!blockedBy) {
		return <RoomBody />;
	}

	const screens: Record<E2EEBlockReason, RoomE2EENotAllowedProps> = {
		'save-password': {
			title: t('__roomName__is_encrypted', { roomName: room.name }),
			subTitle: t('Save_your_encryption_password_to_access'),
			icon: 'key',
			action: () => resolve('save-password'),
			btnText: t('Save_E2EE_password'),
		},
		'enter-password': {
			title: t('__roomName__is_encrypted', { roomName: room.name }),
			subTitle: t('Enter_your_E2E_password_to_access'),
			icon: 'key',
			action: () => resolve('enter-password'),
			btnText: t('Enter_your_E2E_password'),
		},
		'waiting-keys': {
			title: t('Check_back_later'),
			subTitle: t('__roomName__encryption_keys_need_to_be_updated', { roomName: room.name }),
			icon: 'clock',
		},
		'update-app': {
			title: t('__roomName__is_encrypted', { roomName: room.name }),
			subTitle: t('Update_app_to_access_encrypted_room'),
			icon: 'warning',
		},
	};

	const { title, subTitle, icon, action, btnText } = screens[blockedBy];

	return <RoomE2EENotAllowed title={title} subTitle={subTitle} icon={icon} action={action} btnText={btnText} />;
};

export default RoomE2EESetup;
