import type { IRoom } from '@rocket.chat/core-typings';
import { Button, Text } from '@rocket.chat/fuselage';
import { GenericModal } from '@rocket.chat/ui-client';
import { lazy } from 'react';
import { useTranslation } from 'react-i18next';

import ModalBody from '../../../../components/ModalBody';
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
		<GenericModal
			icon={null}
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
			<ModalBody>
				{mode === 'matrix' && <MatrixEncryptionDetails room={room} />}
				{mode === 'native' && <NativeEncryptionDetails room={room} />}
				{mode === 'unknown' && <Text>{t('E2E_room_unknown_description')}</Text>}
			</ModalBody>
		</GenericModal>
	);
};

export default RoomEncryptionModal;
