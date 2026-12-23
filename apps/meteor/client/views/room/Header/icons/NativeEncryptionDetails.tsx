import type { IRoom } from '@rocket.chat/core-typings';
import type { E2EEState } from '@rocket.chat/ddp-client/e2ee';
import { Callout, Field, Text } from '@rocket.chat/fuselage';
import { useSetting } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { useE2EERoom } from '../../hooks/useE2EERoom';
import { useE2EERoomState } from '../../hooks/useE2EERoomState';
import { useE2EEState } from '../../hooks/useE2EEState';

export type NativeEncryptionDetailsProps = { room: IRoom };

const useRoomKeyStatus = (room: IRoom, state: E2EEState) => {
	const session = useE2EERoom(room._id);
	const roomState = useE2EERoomState(room._id);

	if (state === 'ENTER_PASSWORD') {
		return 'E2E_room_key_password_required';
	}

	if (state === 'DISABLED' || state === 'ERROR' || roomState === 'DISABLED' || roomState === 'ERROR' || session === null) {
		return 'E2E_room_key_unavailable';
	}

	if (
		(state !== 'READY' && state !== 'SAVE_PASSWORD') ||
		roomState !== 'READY' ||
		(room.e2eKeyId && room.e2eKeyId !== session?.getKeyId())
	) {
		return 'E2E_room_key_waiting';
	}

	return session?.hasKey() ? 'E2E_room_key_ready' : 'E2E_room_key_unavailable';
};

const getRecoveryStatus = (state: E2EEState) => {
	switch (state) {
		case 'SAVE_PASSWORD':
			return 'E2E_recovery_save_password';
		case 'ENTER_PASSWORD':
			return 'E2E_recovery_enter_password';
		default:
			return 'E2E_recovery_password_unknown';
	}
};

const NativeEncryptionDetails = ({ room }: NativeEncryptionDetailsProps) => {
	const { t } = useTranslation();
	const enabled = useSetting('E2E_Enable', false);
	const allowUnencrypted = useSetting('E2E_Allow_Unencrypted_Messages', false);
	const clientState = useE2EEState();
	const state = enabled ? clientState : 'DISABLED';
	const keyStatus = useRoomKeyStatus(room, state);

	return (
		<>
			<Text>{t('E2E_room_native_description')}</Text>
			{allowUnencrypted && <Callout type='warning'>{t('E2E_room_mixed_warning')}</Callout>}
			<Field>
				<Text is='h3' fontScale='p2m'>
					{t('E2E_room_key_status')}
				</Text>
				<Text>{t(keyStatus)}</Text>
			</Field>
			<Field>
				<Text is='h3' fontScale='p2m'>
					{t('Verification')}
				</Text>
				<Text>{t('E2E_native_verification_unavailable')}</Text>
			</Field>
			<Field>
				<Text is='h3' fontScale='p2m'>
					{t('Devices')}
				</Text>
				<Text>{t('E2E_native_devices_unavailable')}</Text>
			</Field>
			<Field>
				<Text is='h3' fontScale='p2m'>
					{t('E2E_recovery')}
				</Text>
				<Text>{t(getRecoveryStatus(state))}</Text>
			</Field>
		</>
	);
};

export default NativeEncryptionDetails;
