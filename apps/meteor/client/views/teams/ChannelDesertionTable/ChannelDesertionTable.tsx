import type { IRoom, Serialized } from '@rocket.chat/core-typings';
import { CheckBox } from '@rocket.chat/fuselage';
import { GenericTable, GenericTableHeaderCell, GenericTableHeader, GenericTableBody, useSort } from '@rocket.chat/ui-client';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import ChannelDesertionTableRow from './ChannelDesertionTableRow';
import ChannelSelectionFrame from '../layout/ChannelSelectionFrame';
import SelectAllHeader from '../layout/SelectAllHeader';

export type ChannelDesertionTableProps = {
	lastOwnerWarning?: string;
	rooms?: (Serialized<IRoom> & { isLastOwner?: boolean })[];
	eligibleRoomsLength: number | undefined;
	onChangeRoomSelection: (room: Serialized<IRoom>) => void;
	selectedRooms: { [key: string]: Serialized<IRoom> };
	onToggleAllRooms: () => void;
};

const ChannelDesertionTable = ({
	rooms,
	eligibleRoomsLength,
	onChangeRoomSelection,
	selectedRooms,
	onToggleAllRooms,
	lastOwnerWarning,
}: ChannelDesertionTableProps) => {
	const { sortBy, sortDirection, setSort } = useSort<'name' | 'ts'>('name');

	const { t } = useTranslation();

	const selectedRoomsLength = Object.values(selectedRooms).filter(Boolean).length;

	const checked = eligibleRoomsLength === selectedRoomsLength;
	const indeterminate = eligibleRoomsLength && eligibleRoomsLength > selectedRoomsLength ? selectedRoomsLength > 0 : false;

	const results = useMemo(() => {
		if (!rooms) {
			return [];
		}

		const direction = sortDirection === 'asc' ? 1 : -1;

		return rooms.toSorted((a, b) => {
			const aValue = a[sortBy] ?? '';
			const bValue = b[sortBy] ?? '';
			if (!aValue && !bValue) {
				return 0;
			}
			if (!aValue) {
				return 1;
			}
			if (!bValue) {
				return -1;
			}
			return aValue.localeCompare(bValue) * direction;
		});
	}, [rooms, sortBy, sortDirection]);

	return (
		<ChannelSelectionFrame>
			<GenericTable fixed={false}>
				<GenericTableHeader>
					<GenericTableHeaderCell key='name' sort='name' onClick={setSort} direction={sortDirection} active={sortBy === 'name'}>
						<SelectAllHeader checkbox={<CheckBox indeterminate={indeterminate} checked={checked} onChange={onToggleAllRooms} />}>
							{t('Channel_name')}
						</SelectAllHeader>
					</GenericTableHeaderCell>
					<GenericTableHeaderCell key='ts' sort='ts' onClick={setSort} direction={sortDirection} active={sortBy === 'ts'} align='end'>
						{t('Joined_at')}
					</GenericTableHeaderCell>
				</GenericTableHeader>
				<GenericTableBody>
					{results?.map((room, key) => (
						<ChannelDesertionTableRow
							key={key}
							room={room}
							onChange={onChangeRoomSelection}
							selected={'_id' in room && room._id ? !!selectedRooms[room._id] : false}
							lastOwnerWarning={lastOwnerWarning}
						/>
					))}
				</GenericTableBody>
			</GenericTable>
		</ChannelSelectionFrame>
	);
};

export default ChannelDesertionTable;
