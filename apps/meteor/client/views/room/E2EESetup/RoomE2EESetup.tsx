import { useTranslation } from 'react-i18next';

import { e2ePasswordPrompts } from '../../../lib/e2ee';
import RoomBody from '../body/RoomBody';
import { useRoom } from '../contexts/RoomContext';
import { useE2EERoomState } from '../hooks/useE2EERoomState';
import { useE2EEState } from '../hooks/useE2EEState';
import RoomE2EENotAllowed from './RoomE2EENotAllowed';

const RoomE2EESetup = () => {
	const room = useRoom();

	const e2eeState = useE2EEState();
	const e2eRoomState = useE2EERoomState(room._id);

	const { t } = useTranslation();

	if (e2eeState === 'SAVE_PASSWORD') {
		return (
			<RoomE2EENotAllowed
				title={t('__roomName__is_encrypted', { roomName: room.name })}
				subTitle={t('Save_your_encryption_password_to_access')}
				icon='key'
				action={e2ePasswordPrompts.openSavePasswordModal}
				btnText={t('Save_E2EE_password')}
			/>
		);
	}

	if (e2eeState === 'ENTER_PASSWORD') {
		return (
			<RoomE2EENotAllowed
				title={t('__roomName__is_encrypted', { roomName: room.name })}
				subTitle={t('Enter_your_E2E_password_to_access')}
				icon='key'
				action={e2ePasswordPrompts.openEnterPasswordModal}
				btnText={t('Enter_your_E2E_password')}
			/>
		);
	}

	if (e2eRoomState === 'WAITING_KEYS') {
		return (
			<RoomE2EENotAllowed
				title={t('Check_back_later')}
				subTitle={t('__roomName__encryption_keys_need_to_be_updated', { roomName: room.name })}
				icon='clock'
			/>
		);
	}

	return <RoomBody />;
};

export default RoomE2EESetup;
