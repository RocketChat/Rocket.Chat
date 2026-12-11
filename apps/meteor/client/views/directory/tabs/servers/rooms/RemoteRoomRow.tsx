import { Button, Icon } from '@rocket.chat/fuselage';
import { GenericTableCell, GenericTableRow } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import TableIdentityCell from '../../../../../components/TableCells/TableIdentityCell';
import TagList from '../../../../../components/TagList';
import type { RemoteRoom } from '../types';

export type RemoteRoomRowProps = {
	room: RemoteRoom;
	mediaQuery: boolean;
	/** Whether a join of this room is under way */
	joining: boolean;
	onJoin: (room: RemoteRoom) => void;
	onOpen: (joined: NonNullable<RemoteRoom['joined']>) => void;
};

/** A room another server lists: who it is, what it says of itself, and how to get in (fmn-spiral-6 remote-rooms R4, R5, R10) */
const RemoteRoomRow = ({ room, mediaQuery, joining, onJoin, onOpen }: RemoteRoomRowProps) => {
	const { t } = useTranslation();
	const { jid, name, description, occupants, membersOnly, passwordProtected, moderated, joined } = room;
	const tags = [
		...(membersOnly ? [t('Members_only')] : []),
		...(moderated ? [t('Moderated')] : []),
		...(passwordProtected ? [t('Password_protected')] : []),
	];
	const roomName = name || jid;

	return (
		<GenericTableRow>
			<GenericTableCell>
				<TableIdentityCell media={<Icon name='globe' size='x20' />} title={roomName} subtitle={name ? jid : undefined}>
					{tags.length > 0 && <TagList tags={tags} disabled />}
				</TableIdentityCell>
			</GenericTableCell>
			{mediaQuery && (
				<GenericTableCell color='hint' truncate>
					{description}
				</GenericTableCell>
			)}
			<GenericTableCell color='hint' truncate>
				{occupants}
			</GenericTableCell>
			<GenericTableCell>
				{joined && (
					<Button size='small' variant='secondary' onClick={() => onOpen(joined)} aria-label={t('Open_room_name', { roomName })}>
						{t('Open')}
					</Button>
				)}
				{!joined && (
					<Button
						size='small'
						variant='primary'
						loading={joining}
						onClick={() => onJoin(room)}
						aria-label={t('Join_room_name', { roomName })}
					>
						{t('Join')}
					</Button>
				)}
			</GenericTableCell>
		</GenericTableRow>
	);
};

export default RemoteRoomRow;
