import type { IRoom, Serialized } from '@rocket.chat/core-typings';
import { CheckBox } from '@rocket.chat/fuselage';
import { GenericTable, GenericTableHeaderCell, GenericTableBody, GenericTableHeader, useSort } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import ChannelDeletionTableRow from './ChannelDeletionTableRow';
import ChannelSelectionFrame from '../../../../layout/ChannelSelectionFrame';
import SelectAllHeader from '../../../../layout/SelectAllHeader';

export type ChannelDeletionTableProps = {
	rooms: Serialized<IRoom>[];
	onToggleAllRooms: () => void;
	onChangeRoomSelection: (room: Serialized<IRoom>) => void;
	selectedRooms: { [key: string]: Serialized<IRoom> };
};

const ChannelDeletionTable = ({ rooms, onChangeRoomSelection, selectedRooms, onToggleAllRooms }: ChannelDeletionTableProps) => {
	const { t } = useTranslation();
	const { sortBy, sortDirection, setSort } = useSort<'name' | 'usersCount'>('name');

	const selectedRoomsLength = Object.values(selectedRooms).filter(Boolean).length;

	const getSortedChannels = () => {
		if (rooms) {
			const sortedRooms = [...rooms];
			if (sortBy === 'name') {
				sortedRooms.sort((a, b) => (a.name && b.name ? a.name.localeCompare(b.name) : 0));
			}
			if (sortBy === 'usersCount') {
				sortedRooms.sort((a, b) => a.usersCount - b.usersCount);
			}
			if (sortDirection === 'desc') {
				return sortedRooms?.reverse();
			}
			return sortedRooms;
		}
	};

	const sortedRooms = getSortedChannels();

	const checked = rooms.length === selectedRoomsLength;
	const indeterminate = rooms.length > selectedRoomsLength && selectedRoomsLength > 0;

	const headers = (
		<>
			<GenericTableHeaderCell key='name' sort='name' onClick={setSort} direction={sortDirection} active={sortBy === 'name'}>
				<SelectAllHeader checkbox={<CheckBox indeterminate={indeterminate} checked={checked} onChange={onToggleAllRooms} />}>
					{t('Channel_name')}
				</SelectAllHeader>
			</GenericTableHeaderCell>
			<GenericTableHeaderCell
				key='usersCount'
				sort='usersCount'
				onClick={setSort}
				direction={sortDirection}
				active={sortBy === 'usersCount'}
				align='end'
			>
				{t('Members')}
			</GenericTableHeaderCell>
		</>
	);

	return (
		<ChannelSelectionFrame>
			<GenericTable>
				<GenericTableHeader>{headers}</GenericTableHeader>
				<GenericTableBody>
					{sortedRooms?.map((room) => (
						<ChannelDeletionTableRow room={room} key={room._id} onChange={onChangeRoomSelection} selected={!!selectedRooms[room._id]} />
					))}
				</GenericTableBody>
			</GenericTable>
		</ChannelSelectionFrame>
	);
};

export default ChannelDeletionTable;
