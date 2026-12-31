import type { IRoom, Serialized } from '@rocket.chat/core-typings';
import { GenericModal } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import ModalBody from '../../../../../../components/ModalBody';
import ModalParagraph from '../../../../../../components/ModalParagraph';
import ChannelDesertionTable from '../../../../ChannelDesertionTable';

export type LeaveTeamModalChannelsProps = {
	rooms?: (Serialized<IRoom> & { isLastOwner?: boolean })[];
	onToggleAllRooms: () => void;
	onChangeRoomSelection: (room: Serialized<IRoom> & { isLastOwner?: boolean }) => void;
	onConfirm: () => void;
	onCancel: () => void;
	eligibleRoomsLength: number;
	selectedRooms: {
		[key: string]: Serialized<IRoom> & { isLastOwner?: boolean };
	};
};

const LeaveTeamModalChannels = ({
	rooms,
	onToggleAllRooms,
	onChangeRoomSelection,
	onConfirm,
	onCancel,
	eligibleRoomsLength,
	selectedRooms,
}: LeaveTeamModalChannelsProps) => {
	const { t } = useTranslation();

	return (
		<GenericModal
			variant='warning'
			title={t('Teams_leave')}
			onConfirm={onConfirm}
			onCancel={onCancel}
			onClose={onCancel}
			confirmText={t('Continue')}
		>
			<ModalBody>
				<ModalParagraph>{t('Teams_leave_channels')}</ModalParagraph>
				<ChannelDesertionTable
					rooms={rooms}
					lastOwnerWarning={t('Teams_channels_last_owner_leave_channel_warning')}
					onToggleAllRooms={onToggleAllRooms}
					eligibleRoomsLength={eligibleRoomsLength}
					onChangeRoomSelection={onChangeRoomSelection}
					selectedRooms={selectedRooms}
				/>
			</ModalBody>
		</GenericModal>
	);
};

export default LeaveTeamModalChannels;
