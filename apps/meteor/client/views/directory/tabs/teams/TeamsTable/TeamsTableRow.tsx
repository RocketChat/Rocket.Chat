import type { IRoom, Serialized } from '@rocket.chat/core-typings';
import { Avatar } from '@rocket.chat/fuselage';
import { GenericTableRow, GenericTableCell } from '@rocket.chat/ui-client';
import type { KeyboardEvent, MouseEvent } from 'react';

import MarkdownText from '../../../../../components/MarkdownText';
import { RoomIcon } from '../../../../../components/RoomIcon';
import TableIdentityCell from '../../../../../components/TableCells/TableIdentityCell';
import { useFormatDate } from '../../../../../hooks/useFormatDate';
import { roomCoordinator } from '../../../../../lib/rooms/roomCoordinator';
import RoomTags from '../../../RoomTags';

export type TeamsTableRowProps = {
	onClick: (name: IRoom['name'], type: IRoom['t']) => (e: KeyboardEvent | MouseEvent) => void;
	team: Serialized<IRoom & { roomsCount: number }>;
	mediaQuery: boolean;
};

const TeamsTableRow = ({ onClick, team, mediaQuery }: TeamsTableRowProps) => {
	const formatDate = useFormatDate();
	const { _id, ts, t, name, fname, topic, roomsCount } = team;
	const avatarUrl = roomCoordinator.getRoomDirectives(t).getAvatarPath(team);

	return (
		<GenericTableRow key={_id} onKeyDown={onClick(name, t)} onClick={onClick(name, t)} tabIndex={0} role='link' action>
			<GenericTableCell>
				<TableIdentityCell
					media={avatarUrl && <Avatar size='x40' title={fname || name} url={avatarUrl} />}
					titleIcon={<RoomIcon room={team} />}
					title={fname || name}
					titleAddon={<RoomTags room={team} />}
					subtitle={topic && <MarkdownText variant='inlineWithoutBreaks' fontScale='p2' color='hint' withTruncatedText content={topic} />}
				/>
			</GenericTableCell>
			<GenericTableCell color='hint' truncate>
				{roomsCount}
			</GenericTableCell>
			{mediaQuery && ts && (
				<GenericTableCell color='hint' truncate>
					{formatDate(ts)}
				</GenericTableCell>
			)}
		</GenericTableRow>
	);
};

export default TeamsTableRow;
