import type { IRoom } from '@rocket.chat/core-typings';
import { Button, Text } from '@rocket.chat/fuselage';
import EncryptionModal from '@rocket.chat/ui-e2ee/layout/EncryptionModal';
import { lazy } from 'react';
import { useTranslation } from 'react-i18next';

import type { RoomEncryption } from './useRoomEncryption';

const MatrixEncryptionDetails = lazy(() => import('./MatrixEncryptionDetails'));
const NativeEncryptionDetails = lazy(() => import('./NativeEncryptionDetails'));

type RoomEncryptionModalProps = {
	room: IRoom;
	mode: RoomEncryption;
	title: string;
	onClose: () => void;
};

const RoomEncryptionModal = ({ room, mode, title, onClose }: RoomEncryptionModalProps) => {
	const { t } = useTranslation();

	return (
		<EncryptionModal
			title={title}
			onClose={onClose}
			actions={
				<>
					<Button variant='secondary' onPress={onClose}>
						{t('Close')}
					</Button>
					{mode === 'matrix' && (
						<Button is='a' href='/account/security#matrix-devices' data-testid='matrix-recovery-resume' variant='primary' onPress={onClose}>
							{t('E2E_room_manage')}
						</Button>
					)}
				</>
			}
		>
			{mode === 'matrix' && <MatrixEncryptionDetails room={room} />}
			{mode === 'native' && <NativeEncryptionDetails room={room} />}
			{mode === 'unknown' && <Text>{t('E2E_room_unknown_description')}</Text>}
		</EncryptionModal>
	);
};

export default RoomEncryptionModal;
