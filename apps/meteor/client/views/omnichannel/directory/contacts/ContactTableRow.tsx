import { css } from '@rocket.chat/css-in-js';
import { useStyle } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import type { ILivechatContactWithManagerData } from '@rocket.chat/rest-typings';
import { GenericTableCell, GenericTableRow } from '@rocket.chat/ui-client';

import ContactItemMenu from './ContactItemMenu';
import { OmnichannelRoomIcon } from '../../../../components/RoomIcon/OmnichannelRoomIcon';
import TableIconLabel from '../../../../components/TableCells/TableIconLabel';
import TableTimestamp from '../../../../components/TableCells/TableTimestamp';
import { useFormatDate } from '../../../../hooks/useFormatDate';
import { useTimeFromNow } from '../../../../hooks/useTimeFromNow';
import { useOmnichannelSource } from '../../hooks/useOmnichannelSource';
import { useOmnichannelDirectoryRouter } from '../hooks/useOmnichannelDirectoryRouter';

/**
 * TODO: We should have a variant for aligning row cell instead of using custom CSS
 **/
const customAlignTop = css`
	td {
		vertical-align: top;
	}
`;

const ContactTableRow = ({ _id, name, contactManager, lastChat, channels }: ILivechatContactWithManagerData) => {
	const customAlignTopClassName = useStyle(customAlignTop);
	const { getSourceLabel } = useOmnichannelSource();
	const getTimeFromNow = useTimeFromNow(true);
	const formatDate = useFormatDate();
	const omnichannelDirectoryRouter = useOmnichannelDirectoryRouter();

	const latestChannel = channels?.sort((a, b) => {
		if (a.lastChat && b.lastChat) {
			return a.lastChat.ts > b.lastChat.ts ? -1 : 1;
		}

		return 0;
	})[0];

	const onRowClick = useStableCallback((id: string) =>
		omnichannelDirectoryRouter.navigate({
			id,
			tab: 'contacts',
			context: 'details',
		}),
	);

	return (
		<GenericTableRow
			action
			key={_id}
			tabIndex={0}
			rcx-show-call-button-on-hover
			className={customAlignTopClassName}
			onClick={() => onRowClick(_id)}
		>
			<GenericTableCell strong color='default' truncate>
				{name}
			</GenericTableCell>
			<GenericTableCell truncate>
				{latestChannel?.details && (
					<TableIconLabel icon={<OmnichannelRoomIcon size='x20' source={latestChannel.details} />}>
						{getSourceLabel(latestChannel.details)}
					</TableIconLabel>
				)}
			</GenericTableCell>
			<GenericTableCell truncate>{contactManager?.username}</GenericTableCell>
			<GenericTableCell truncate>
				{lastChat && <TableTimestamp date={formatDate(lastChat.ts)} relative={getTimeFromNow(lastChat.ts)} />}
			</GenericTableCell>
			<GenericTableCell>
				<ContactItemMenu _id={_id} name={name} channels={channels} />
			</GenericTableCell>
		</GenericTableRow>
	);
};

export default ContactTableRow;
