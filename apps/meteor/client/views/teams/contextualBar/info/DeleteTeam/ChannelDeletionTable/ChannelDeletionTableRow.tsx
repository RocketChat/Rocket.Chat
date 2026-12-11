import type { IRoom, Serialized } from '@rocket.chat/core-typings';
import { CheckBox } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { GenericTableRow, GenericTableCell } from '@rocket.chat/ui-client';
import { useId } from 'react';

import { RoomIcon } from '../../../../../../components/RoomIcon';
import ChannelSelectionCell from '../../../../layout/ChannelSelectionCell';

export type ChannelDeletionTableRowProps = {
	room: Serialized<IRoom>;
	onChange: (room: Serialized<IRoom>) => void;
	selected: boolean;
};

const ChannelDeletionTableRow = ({ room, onChange, selected }: ChannelDeletionTableRowProps) => {
	const { name, fname, usersCount } = room;
	const checkboxId = useId();
	const handleChange = useStableCallback(() => onChange(room));

	return (
		<GenericTableRow action>
			<GenericTableCell truncate>
				<ChannelSelectionCell
					checkbox={<CheckBox id={checkboxId} checked={selected} onChange={handleChange} />}
					checkboxId={checkboxId}
					icon={<RoomIcon room={room} />}
				>
					{fname ?? name}
				</ChannelSelectionCell>
			</GenericTableCell>
			<GenericTableCell align='end' truncate>
				{usersCount}
			</GenericTableCell>
		</GenericTableRow>
	);
};

export default ChannelDeletionTableRow;
