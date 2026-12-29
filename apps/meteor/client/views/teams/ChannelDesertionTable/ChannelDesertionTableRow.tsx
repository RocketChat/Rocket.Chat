import type { IRoom, Serialized } from '@rocket.chat/core-typings';
import { CheckBox, Icon } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { GenericTableRow, GenericTableCell, useFormatDateAndTime } from '@rocket.chat/ui-client';
import { useId } from 'react';

import ChannelSelectionCell from '../layout/ChannelSelectionCell';

export type ChannelDesertionTableRowProps = {
	onChange: (room: Serialized<IRoom> & { isLastOwner?: boolean }) => void;
	selected: boolean;
	room: Serialized<IRoom> & { isLastOwner?: boolean };
	lastOwnerWarning?: string;
};

const ChannelDesertionTableRow = ({ room, onChange, selected, lastOwnerWarning }: ChannelDesertionTableRowProps) => {
	const { name, fname, ts, isLastOwner } = room;
	const formatDate = useFormatDateAndTime();
	const checkboxId = useId();
	const handleChange = useStableCallback(() => onChange(room));

	return (
		<GenericTableRow action>
			<GenericTableCell truncate>
				<ChannelSelectionCell
					checkbox={<CheckBox id={checkboxId} checked={selected} onChange={handleChange} disabled={isLastOwner} />}
					checkboxId={checkboxId}
					icon={<Icon name={room.t === 'p' ? 'hashtag-lock' : 'hashtag'} />}
					addon={isLastOwner && <Icon size='x16' name='info-circled' color='danger' title={lastOwnerWarning} />}
					disabled={isLastOwner}
				>
					{fname ?? name}
				</ChannelSelectionCell>
			</GenericTableCell>
			<GenericTableCell align='end' truncate>
				{formatDate(ts)}
			</GenericTableCell>
		</GenericTableRow>
	);
};

export default ChannelDesertionTableRow;
