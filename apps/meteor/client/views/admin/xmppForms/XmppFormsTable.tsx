import { Button, Pagination, type TableColumnWidth } from '@rocket.chat/fuselage';
import { useDebouncedValue } from '@rocket.chat/fuselage-hooks';
import {
	GenericError,
	GenericNoResults,
	GenericTable,
	GenericTableBody,
	GenericTableCell,
	GenericTableHeader,
	GenericTableHeaderCell,
	GenericTableLoadingTable,
	GenericTableRow,
	useFormatDateAndTime,
	usePaginatedQuery,
	usePagination,
} from '@rocket.chat/ui-client';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import XmppFormMenu from './XmppFormMenu';
import { FilterBar, FilterBarSearch } from '../../../components/FilterBar';
import TableIdentityCell from '../../../components/TableCells/TableIdentityCell';
import { xmppFormsQueryKeys } from '../../../lib/queryKeys';

const columns: TableColumnWidth[] = ['auto', 'auto', 'auto', 'auto', 40];

export type XmppFormsTableProps = {
	onAdd: () => void;
};

/**
 * The published forms: what each is called and where remote clients find it, where its completed forms land, how many
 * remote entities follow it, and its last change.
 */
const XmppFormsTable = ({ onAdd }: XmppFormsTableProps) => {
	const { t } = useTranslation();
	const formatDate = useFormatDateAndTime();

	const [text, setText] = useState('');
	const debouncedText = useDebouncedValue(text, 200);
	const getForms = useEndpoint('GET', '/v1/xmpp/forms.list');

	const query = useMemo(() => (debouncedText ? { text: debouncedText } : {}), [debouncedText]);
	const queryKey = xmppFormsQueryKeys.list(query);
	const { current, itemsPerPage, setItemsPerPage, setCurrent, ...paginationProps } = usePagination({ resetKey: queryKey });

	const { data, isLoading, isError, refetch } = usePaginatedQuery({
		query: {
			queryKey,
			queryFn: (page) => getForms({ ...query, ...page }),
		},
		itemsKey: 'forms',
		offset: current,
		count: itemsPerPage,
	});

	const renderContent = () => {
		if (isError) {
			return <GenericError buttonAction={() => void refetch()} buttonTitle={t('Retry')} />;
		}

		if (!isLoading && !data?.forms.length) {
			return debouncedText ? (
				<GenericNoResults />
			) : (
				<GenericNoResults
					icon='clipboard'
					title={t('XMPP_Forms_Empty')}
					description={t('XMPP_Forms_Empty_Description')}
					buttonTitle={t('XMPP_Form_Add')}
					buttonAction={onAdd}
				/>
			);
		}

		return (
			<>
				<GenericTable columns={columns} aria-label={t('XMPP_Forms')}>
					<GenericTableHeader>
						<GenericTableHeaderCell>{t('XMPP_Form')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('XMPP_Form_Room')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('XMPP_Form_Subscribers')}</GenericTableHeaderCell>
						<GenericTableHeaderCell>{t('XMPP_Form_Last_Change')}</GenericTableHeaderCell>
						<GenericTableHeaderCell key='spacer' />
					</GenericTableHeader>
					<GenericTableBody>
						{isLoading && <GenericTableLoadingTable headerCells={columns.length} />}
						{data?.forms.map((form) => (
							<GenericTableRow key={form._id}>
								<GenericTableCell>
									<TableIdentityCell title={form.title} subtitle={form.node ?? form.slug} />
								</GenericTableCell>
								<GenericTableCell truncate>{form.roomName ?? t('XMPP_Form_Room_Missing')}</GenericTableCell>
								<GenericTableCell>{form.subscribers}</GenericTableCell>
								<GenericTableCell>
									<TableIdentityCell
										title={formatDate(form.updatedAt)}
										subtitle={t('XMPP_Form_Version_By', { version: form.version, username: form.updatedBy.username ?? form.updatedBy._id })}
									/>
								</GenericTableCell>
								<GenericTableCell>
									<XmppFormMenu formId={form._id} title={form.title} />
								</GenericTableCell>
							</GenericTableRow>
						))}
					</GenericTableBody>
				</GenericTable>
				<Pagination
					divider
					current={current}
					itemsPerPage={itemsPerPage}
					count={data?.total || 0}
					onSetItemsPerPage={setItemsPerPage}
					onSetCurrent={setCurrent}
					{...paginationProps}
				/>
			</>
		);
	};

	return (
		<>
			<FilterBar>
				<FilterBarSearch placeholder={t('XMPP_Forms_Search')} value={text} onChange={(event) => setText(event.target.value)} />
				<Button variant='primary' onClick={onAdd}>
					{t('XMPP_Form_Add')}
				</Button>
			</FilterBar>
			{renderContent()}
		</>
	);
};

export default XmppFormsTable;
