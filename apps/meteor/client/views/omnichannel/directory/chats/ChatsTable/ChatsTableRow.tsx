import type { IOmnichannelRoomWithDepartment } from '@rocket.chat/core-typings';
import { css } from '@rocket.chat/css-in-js';
import { useStyle } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { GenericTableCell, GenericTableRow } from '@rocket.chat/ui-client';
import { usePermission } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import RemoveChatButton from './RemoveChatButton';
import { OmnichannelRoomIcon } from '../../../../../components/RoomIcon/OmnichannelRoomIcon';
import TableIconLabel from '../../../../../components/TableCells/TableIconLabel';
import TableIdentityCell from '../../../../../components/TableCells/TableIdentityCell';
import TableTimestamp from '../../../../../components/TableCells/TableTimestamp';
import TagList from '../../../../../components/TagList';
import { useFormatDate } from '../../../../../hooks/useFormatDate';
import { useTimeFromNow } from '../../../../../hooks/useTimeFromNow';
import OmnichannelVerificationTag from '../../../components/OmnichannelVerificationTag';
import RoomActivityIcon from '../../../components/RoomActivityIcon';
import { useOmnichannelPriorities } from '../../../hooks/useOmnichannelPriorities';
import { useOmnichannelSource } from '../../../hooks/useOmnichannelSource';
import { PriorityIcon } from '../../../priorities/PriorityIcon';
import { useOmnichannelDirectoryRouter } from '../../hooks/useOmnichannelDirectoryRouter';

/**
 * TODO: We should have a variant for aligning row cell instead of using custom CSS
 **/
const customAlignTop = css`
	td {
		vertical-align: top;
	}
`;

const ChatsTableRow = (room: IOmnichannelRoomWithDepartment) => {
	const customAlignTopClassName = useStyle(customAlignTop);
	const { t } = useTranslation();
	const { _id, fname, tags, servedBy, ts, department, open, priorityWeight, lm, onHold, source, verified } = room;
	const { enabled: isPriorityEnabled } = useOmnichannelPriorities();
	const getTimeFromNow = useTimeFromNow(true);
	const formatDate = useFormatDate();
	const { getSourceLabel } = useOmnichannelSource();

	const canRemoveClosedChats = usePermission('remove-closed-livechat-room');
	const omnichannelDirectoryRouter = useOmnichannelDirectoryRouter();

	const getStatusText = (open = false, onHold = false): string => {
		if (!open) {
			return t('Closed');
		}

		if (open && !servedBy) {
			return t('Queued');
		}

		return onHold ? t('On_Hold_Chats') : t('Room_Status_Open');
	};

	const onRowClick = useStableCallback((id: string) =>
		omnichannelDirectoryRouter.navigate({
			tab: 'chats',
			context: 'info',
			id,
		}),
	);

	return (
		<GenericTableRow className={customAlignTopClassName} key={_id} tabIndex={0} onClick={() => onRowClick(_id)} action>
			<GenericTableCell truncate>
				<TableIdentityCell title={fname}>{tags && tags.length > 0 && <TagList tags={tags} disabled />}</TableIdentityCell>
			</GenericTableCell>
			{isPriorityEnabled && (
				<GenericTableCell>
					<PriorityIcon level={priorityWeight} />
				</GenericTableCell>
			)}
			<GenericTableCell truncate>
				<TableIconLabel icon={<OmnichannelRoomIcon size='x20' source={source} />}>{getSourceLabel(source)}</TableIconLabel>
			</GenericTableCell>
			<GenericTableCell truncate>{servedBy?.username}</GenericTableCell>
			<GenericTableCell>
				<OmnichannelVerificationTag verified={verified} />
			</GenericTableCell>
			<GenericTableCell truncate>{department?.name}</GenericTableCell>
			<GenericTableCell truncate>
				<TableTimestamp date={formatDate(ts)} relative={getTimeFromNow(ts)} />
			</GenericTableCell>
			<GenericTableCell truncate>{lm && <TableTimestamp date={formatDate(lm)} relative={getTimeFromNow(lm)} />}</GenericTableCell>
			<GenericTableCell truncate>
				<TableIconLabel icon={<RoomActivityIcon room={room} />}>{getStatusText(open, onHold)}</TableIconLabel>
			</GenericTableCell>
			{canRemoveClosedChats && <GenericTableCell>{!open && <RemoveChatButton _id={_id} />}</GenericTableCell>}
		</GenericTableRow>
	);
};

export default ChatsTableRow;
