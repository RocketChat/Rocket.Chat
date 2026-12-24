import type { IRoom } from '@rocket.chat/core-typings';
import {
	Button,
	FieldGroup,
	Modal,
	ModalClose,
	ModalContent,
	ModalFooter,
	ModalFooterControllers,
	ModalHeader,
	ModalTitle,
	Text,
} from '@rocket.chat/fuselage';
import { lazy, useId } from 'react';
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
	const id = useId();

	return (
		<Modal aria-labelledby={id}>
			<ModalHeader>
				<ModalTitle id={id}>{title}</ModalTitle>
				<ModalClose title={t('Close')} aria-label={t('Close')} onPress={onClose} />
			</ModalHeader>
			<ModalContent>
				<FieldGroup>
					{mode === 'matrix' && <MatrixEncryptionDetails room={room} />}
					{mode === 'native' && <NativeEncryptionDetails room={room} />}
					{mode === 'unknown' && <Text>{t('E2E_room_unknown_description')}</Text>}
				</FieldGroup>
			</ModalContent>
			<ModalFooter>
				<ModalFooterControllers wrap>
					<Button variant='secondary' onPress={onClose}>
						{t('Close')}
					</Button>
					{mode === 'matrix' && (
						<Button is='a' href='/account/security#matrix-devices' data-testid='matrix-recovery-resume' variant='primary' onPress={onClose}>
							{t('E2E_room_manage')}
						</Button>
					)}
				</ModalFooterControllers>
			</ModalFooter>
		</Modal>
	);
};

export default RoomEncryptionModal;
