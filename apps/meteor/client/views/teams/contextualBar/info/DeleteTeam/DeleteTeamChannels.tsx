import type { IRoom, Serialized } from '@rocket.chat/core-typings';
import { Text } from '@rocket.chat/fuselage';
import { GenericModal } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import ChannelDeletionTable from './ChannelDeletionTable';
import ModalBody from '../../../../../components/ModalBody';
import ModalParagraph from '../../../../../components/ModalParagraph';

export type DeleteTeamChannelsProps = {
	rooms: Serialized<IRoom>[];
	onCancel: () => void;
	selectedRooms: { [key: string]: Serialized<IRoom> };
	onToggleAllRooms: () => void;
	onConfirm: () => void;
	onChangeRoomSelection: (room: Serialized<IRoom>) => void;
};

const DeleteTeamChannels = ({
	rooms,
	onCancel,
	selectedRooms,
	onToggleAllRooms,
	onConfirm,
	onChangeRoomSelection,
}: DeleteTeamChannelsProps) => {
	const { t } = useTranslation();

	return (
		<GenericModal
			variant='warning'
			title={t('Teams_about_the_channels')}
			onConfirm={onConfirm}
			onCancel={onCancel}
			onClose={onCancel}
			confirmText={t('Continue')}
		>
			<ModalBody>
				<ModalParagraph>
					<Text is='strong' color='status-font-on-danger'>
						{t('Team_Delete_Channel_modal_content_danger')}
					</Text>{' '}
					{t('Teams_delete_team_Warning')}
				</ModalParagraph>
				<ModalParagraph>
					{t('Teams_delete_team_choose_channels')} {t('Teams_delete_team_public_notice')}
				</ModalParagraph>
				<ChannelDeletionTable
					rooms={rooms}
					onToggleAllRooms={onToggleAllRooms}
					onChangeRoomSelection={onChangeRoomSelection}
					selectedRooms={selectedRooms}
				/>
			</ModalBody>
		</GenericModal>
	);
};

export default DeleteTeamChannels;
