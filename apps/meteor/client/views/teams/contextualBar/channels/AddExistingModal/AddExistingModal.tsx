import type { IRoom } from '@rocket.chat/core-typings';
import {
	Button,
	Field,
	FieldLabel,
	FieldRow,
	Modal,
	ModalClose,
	ModalContent,
	ModalFooter,
	ModalFooterControllers,
	ModalHeader,
	ModalTitle,
} from '@rocket.chat/fuselage';
import { GenericModal } from '@rocket.chat/ui-client';
import { useToastMessageDispatch, useEndpoint } from '@rocket.chat/ui-contexts';
import { memo, useCallback, useId, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import RoomsAvailableForTeamsAutoComplete from './RoomsAvailableForTeamsAutoComplete';
import AbacAttributesRemovalWarning from '../../../../../components/ABAC/AbacAttributesRemovalWarning';
import ModalCalloutContent from '../../../../../components/ModalCalloutContent';

type AddExistingModalFormData = {
	rooms: IRoom['_id'][];
};

export type AddExistingModalProps = {
	teamId: string;
	onClose: () => void;
	reload?: () => void;
};

// TODO: Use GenericModal instead of Modal
const AddExistingModal = ({ teamId, onClose, reload }: AddExistingModalProps) => {
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();
	const channelsFieldId = useId();

	const addRoomEndpoint = useEndpoint('POST', '/v1/teams.addRooms');
	const [abacRoomNames, setAbacRoomNames] = useState<string[]>([]);
	const [roomsToConfirm, setRoomsToConfirm] = useState<IRoom['_id'][]>();

	const {
		control,
		formState: { isDirty },
		handleSubmit,
	} = useForm<AddExistingModalFormData>({ defaultValues: { rooms: [] } });

	const handleAddChannels = useCallback(
		async ({ rooms }: AddExistingModalFormData) => {
			try {
				await addRoomEndpoint({
					rooms,
					teamId,
				});

				dispatchToastMessage({ type: 'success', message: t('Channels_added') });
				reload?.();
			} catch (error) {
				dispatchToastMessage({ type: 'error', message: error });
			} finally {
				onClose();
			}
		},
		[addRoomEndpoint, teamId, onClose, dispatchToastMessage, reload, t],
	);

	const handleSubmitRooms = useCallback(
		async ({ rooms }: AddExistingModalFormData) => {
			if (abacRoomNames.length) {
				setRoomsToConfirm(rooms);
				return;
			}

			await handleAddChannels({ rooms });
		},
		[abacRoomNames, handleAddChannels],
	);

	if (roomsToConfirm) {
		return (
			<GenericModal
				variant='warning'
				title={t('Confirmation')}
				confirmText={t('Add')}
				onConfirm={() => handleAddChannels({ rooms: roomsToConfirm })}
				onCancel={onClose}
				onClose={onClose}
			>
				<ModalCalloutContent>
					<AbacAttributesRemovalWarning roomNames={abacRoomNames} />
				</ModalCalloutContent>
			</GenericModal>
		);
	}

	return (
		<Modal aria-label={t('Team_Add_existing_channels')} onSubmit={handleSubmit(handleSubmitRooms)}>
			<ModalHeader>
				<ModalTitle>{t('Team_Add_existing_channels')}</ModalTitle>
				<ModalClose onClick={onClose} />
			</ModalHeader>
			<ModalContent>
				<Field>
					<FieldLabel htmlFor={channelsFieldId}>{t('Channels')}</FieldLabel>
					<FieldRow>
						<Controller
							control={control}
							name='rooms'
							render={({ field: { value, onChange } }) => (
								<RoomsAvailableForTeamsAutoComplete
									id={channelsFieldId}
									value={value}
									onChange={onChange}
									onAbacRoomsChange={setAbacRoomNames}
								/>
							)}
						/>
					</FieldRow>
				</Field>
			</ModalContent>
			<ModalFooter>
				<ModalFooterControllers>
					<Button onClick={onClose}>{t('Cancel')}</Button>
					<Button disabled={!isDirty} type='submit' variant='primary'>
						{t('Add')}
					</Button>
				</ModalFooterControllers>
			</ModalFooter>
		</Modal>
	);
};

export default memo(AddExistingModal);
