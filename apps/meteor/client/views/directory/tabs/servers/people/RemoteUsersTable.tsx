import { Button } from '@rocket.chat/fuselage';
import type { TableColumnWidth } from '@rocket.chat/fuselage';
import {
	GenericNoResults,
	GenericTable,
	GenericTableBody,
	GenericTableCell,
	GenericTableHeader,
	GenericTableHeaderCell,
	GenericTableRow,
} from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import TableIdentityCell from '../../../../../components/TableCells/TableIdentityCell';
import type { RemoteUserSearchResults } from '../types';

/** XEP-0055 columns outside a data form carry no label; these are their names */
const LEGACY_COLUMN_LABELS: Record<string, string> = { first: 'First_name', last: 'Last_name', nick: 'Nickname', email: 'Email' };

export type RemoteUsersTableProps = {
	results: RemoteUserSearchResults;
	/** The JID of the user a direct message is being opened with, if any */
	messaging?: string;
	onMessage: (jid: string) => void;
};

/** The users another server's directory found, each with the action that starts a direct message (fmn-spiral-6 remote-rooms R6) */
const RemoteUsersTable = ({ results, messaging, onMessage }: RemoteUsersTableProps) => {
	const { t } = useTranslation();
	const { columns, users, service } = results;

	if (!users.length) {
		return <GenericNoResults description={t('Remote_users_none_description', { service })} />;
	}

	const labelOf = (column: (typeof columns)[number]) =>
		column.label || (LEGACY_COLUMN_LABELS[column.var] ? t(LEGACY_COLUMN_LABELS[column.var]) : column.var);
	const widths: TableColumnWidth[] = ['auto', ...columns.map(() => 'auto' as const), '150px'];

	return (
		<GenericTable columns={widths} aria-label={t('Remote_users_of', { service })}>
			<GenericTableHeader>
				<GenericTableHeaderCell key='jid'>{t('Address')}</GenericTableHeaderCell>
				{columns.map((column) => (
					<GenericTableHeaderCell key={column.var}>{labelOf(column)}</GenericTableHeaderCell>
				))}
				<GenericTableHeaderCell key='action'>{t('Action')}</GenericTableHeaderCell>
			</GenericTableHeader>
			<GenericTableBody>
				{users.map((user) => (
					<GenericTableRow key={user.jid}>
						<GenericTableCell>
							<TableIdentityCell title={user.jid} />
						</GenericTableCell>
						{columns.map((column) => (
							<GenericTableCell key={column.var} color='hint' truncate>
								{user.fields[column.var]}
							</GenericTableCell>
						))}
						<GenericTableCell>
							<Button
								size='small'
								variant='secondary'
								loading={messaging === user.jid}
								onClick={() => onMessage(user.jid)}
								aria-label={t('Message_user', { user: user.jid })}
							>
								{t('Message')}
							</Button>
						</GenericTableCell>
					</GenericTableRow>
				))}
			</GenericTableBody>
		</GenericTable>
	);
};

export default RemoteUsersTable;
