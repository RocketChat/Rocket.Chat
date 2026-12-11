import {
	Button,
	ButtonGroup,
	Callout,
	States,
	StatesAction,
	StatesActions,
	StatesIcon,
	StatesSubtitle,
	StatesTitle,
} from '@rocket.chat/fuselage';
import type { TableColumnWidth } from '@rocket.chat/fuselage';
import {
	GenericNoResults,
	GenericTable,
	GenericTableBody,
	GenericTableHeader,
	GenericTableHeaderCell,
	GenericTableLoadingTable,
} from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import RemoteRoomRow from './RemoteRoomRow';
import type { RemoteRoom } from '../types';

export type RemoteRoomsTableProps = {
	/** The conference service whose rooms are shown; none before the user asked for one */
	service?: string;
	rooms: RemoteRoom[];
	mediaQuery: boolean;
	isLoading: boolean;
	/** Why the service could not be listed, already in the user's language */
	error?: string;
	onRetry: () => void;
	truncated: boolean;
	hasMore: boolean;
	isLoadingMore: boolean;
	onLoadMore: () => void;
	joining?: string;
	onJoin: (room: RemoteRoom) => void;
	onOpen: (joined: NonNullable<RemoteRoom['joined']>) => void;
};

/** The rooms of another server's conference service, with their empty, loading and error states (fmn-spiral-6 remote-rooms R4, R5) */
const RemoteRoomsTable = ({
	service,
	rooms,
	mediaQuery,
	isLoading,
	error,
	onRetry,
	truncated,
	hasMore,
	isLoadingMore,
	onLoadMore,
	joining,
	onJoin,
	onOpen,
}: RemoteRoomsTableProps) => {
	const { t } = useTranslation();
	const columns: TableColumnWidth[] = ['auto', ...(mediaQuery ? (['auto'] as const) : []), '100px', '150px'];
	const headers = [
		<GenericTableHeaderCell key='name'>{t('Name')}</GenericTableHeaderCell>,
		mediaQuery && <GenericTableHeaderCell key='description'>{t('Description')}</GenericTableHeaderCell>,
		<GenericTableHeaderCell key='occupants'>{t('Occupants')}</GenericTableHeaderCell>,
		<GenericTableHeaderCell key='action'>{t('Action')}</GenericTableHeaderCell>,
	].filter(Boolean);

	if (!service) {
		return <GenericNoResults icon='globe' title={t('Remote_rooms_browse_title')} description={t('Remote_rooms_browse_description')} />;
	}

	if (isLoading) {
		return (
			<GenericTable columns={columns} aria-busy>
				<GenericTableHeader>{headers}</GenericTableHeader>
				<GenericTableBody>
					<GenericTableLoadingTable headerCells={columns.length} />
				</GenericTableBody>
			</GenericTable>
		);
	}

	if (error) {
		return (
			<States>
				<StatesIcon name='warning' variation='danger' />
				<StatesTitle>{t('Something_went_wrong')}</StatesTitle>
				<StatesSubtitle>{error}</StatesSubtitle>
				<StatesActions>
					<StatesAction onClick={onRetry}>{t('Retry')}</StatesAction>
				</StatesActions>
			</States>
		);
	}

	if (!rooms.length) {
		return <GenericNoResults title={t('Remote_rooms_none')} description={t('Remote_rooms_none_description', { service })} />;
	}

	return (
		<>
			<GenericTable columns={columns} aria-label={t('Remote_rooms_of', { service })}>
				<GenericTableHeader>{headers}</GenericTableHeader>
				<GenericTableBody>
					{rooms.map((room) => (
						<RemoteRoomRow
							key={room.jid}
							room={room}
							mediaQuery={mediaQuery}
							joining={joining === room.jid}
							onJoin={onJoin}
							onOpen={onOpen}
						/>
					))}
				</GenericTableBody>
			</GenericTable>
			{truncated && <Callout type='info'>{t('Remote_rooms_truncated', { count: rooms.length })}</Callout>}
			{hasMore && (
				<ButtonGroup align='center'>
					<Button variant='secondary' loading={isLoadingMore} onClick={onLoadMore}>
						{t('Load_more')}
					</Button>
				</ButtonGroup>
			)}
		</>
	);
};

export default RemoteRoomsTable;
