import { Pagination, type TableColumnWidth } from '@rocket.chat/fuselage';
import { GenericTable, GenericTableBody, GenericTableHeader, GenericTableHeaderCell, usePagination } from '@rocket.chat/ui-client';
import type { AriaAttributes } from 'react';
import { useMemo } from 'react';
import type { Control, UseFormRegister } from 'react-hook-form';
import { useWatch, useFieldArray } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { EditDepartmentFormData } from '../definitions';
import AddAgent from './AddAgent';
import AgentRow from './AgentRow';

export type DepartmentAgentsTableProps = Pick<AriaAttributes, 'aria-labelledby'> & {
	control: Control<EditDepartmentFormData>;
	register: UseFormRegister<EditDepartmentFormData>;
};

function DepartmentAgentsTable({ control, register, 'aria-labelledby': ariaLabelledBy }: DepartmentAgentsTableProps) {
	const { t } = useTranslation();
	const { fields, append, remove } = useFieldArray({ control, name: 'agentList' });
	const agentList = useWatch({ control, name: 'agentList' });

	const { current, itemsPerPage, setItemsPerPage: onSetItemsPerPage, setCurrent: onSetCurrent, ...paginationProps } = usePagination();
	const page = useMemo(() => fields.slice(current, current + itemsPerPage), [current, fields, itemsPerPage]);

	const columns: TableColumnWidth[] = ['x200', 'x140', 'x120', 'x40'];

	const handleRemove = (index: number) => {
		remove(index);
		if (page.length === 1 && current > 0) {
			onSetCurrent(Math.max(0, current - itemsPerPage));
		}
	};

	return (
		<>
			<AddAgent aria-labelledby={ariaLabelledBy} agentList={agentList} onAdd={append} />
			<GenericTable columns={columns} aria-label={t('Agents')}>
				<GenericTableHeader>
					<GenericTableHeaderCell>{t('Name')}</GenericTableHeaderCell>
					<GenericTableHeaderCell>{t('Count')}</GenericTableHeaderCell>
					<GenericTableHeaderCell>{t('Order')}</GenericTableHeaderCell>
					<GenericTableHeaderCell>{t('Remove')}</GenericTableHeaderCell>
				</GenericTableHeader>
				<GenericTableBody>
					{page.map((agent, index) => {
						const actualIndex = current + index;
						return (
							<AgentRow key={agent.id} index={actualIndex} agent={agent} register={register} onRemove={() => handleRemove(actualIndex)} />
						);
					})}
				</GenericTableBody>
			</GenericTable>
			<Pagination
				divider
				current={current}
				itemsPerPage={itemsPerPage}
				count={fields.length}
				onSetItemsPerPage={onSetItemsPerPage}
				onSetCurrent={onSetCurrent}
				{...paginationProps}
			/>
		</>
	);
}

export default DepartmentAgentsTable;
