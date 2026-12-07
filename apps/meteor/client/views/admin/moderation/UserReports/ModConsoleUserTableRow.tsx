import type { IUser, UserReport, Serialized } from '@rocket.chat/core-typings';
import { UserAvatar } from '@rocket.chat/ui-avatar';
import { GenericTableCell, GenericTableRow, useFormatDateAndTime } from '@rocket.chat/ui-client';

import ModConsoleUserActions from './ModConsoleUserActions';
import { normalizeUsername } from '../../../../../lib/utils/normalizeUsername';
import TableIdentityCell from '../../../../components/TableCells/TableIdentityCell';

export type ModConsoleUserRowProps = {
	report: Serialized<Pick<UserReport, '_id' | 'reportedUser' | 'ts'> & { count: number }>;
	onClick: (id: IUser['_id']) => void;
	isDesktopOrLarger: boolean;
};

const ModConsoleUserTableRow = ({ report, onClick, isDesktopOrLarger }: ModConsoleUserRowProps) => {
	const { reportedUser, count, ts } = report;
	const { _id, name, createdAt, emails } = reportedUser;
	const username = reportedUser.username ? normalizeUsername(reportedUser.username) : undefined;

	const formatDateAndTime = useFormatDateAndTime();

	return (
		<GenericTableRow key={_id} onClick={(): void => onClick(_id)} tabIndex={0} role='link' action>
			<GenericTableCell truncate>
				<TableIdentityCell
					media={username && <UserAvatar size={isDesktopOrLarger ? 'x28' : 'x40'} username={username} />}
					title={name || username}
					subtitle={name && username && `@${username}`}
				/>
			</GenericTableCell>
			<GenericTableCell truncate>{formatDateAndTime(createdAt)}</GenericTableCell>
			<GenericTableCell truncate>{emails?.[0].address}</GenericTableCell>
			<GenericTableCell truncate>{formatDateAndTime(ts)}</GenericTableCell>
			<GenericTableCell truncate>{count}</GenericTableCell>
			<GenericTableCell onClick={(e): void => e.stopPropagation()}>
				<ModConsoleUserActions report={report} onClick={onClick} />
			</GenericTableCell>
		</GenericTableRow>
	);
};

export default ModConsoleUserTableRow;
