import type { ChangeEvent, RefAttributes } from 'react';
import { useMemo } from 'react';

import { Input, type InputProps } from '../InputBox';
import type { PaginatedSelectProps } from './PaginatedSelect';
import { PaginatedSelect } from './PaginatedSelect';

export type PaginatedSelectFilteredProps = Omit<PaginatedSelectProps, 'setFilter'> &
	RefAttributes<HTMLInputElement> & {
		setFilter: (value: string | undefined | number) => void;
	};

const PaginatedSelectFiltered = ({ filter, setFilter, options, placeholder, ...props }: PaginatedSelectFilteredProps) => {
	const anchor = useMemo(
		() =>
			({
				filter,
				'onChange': _onChange,
				'rcx-input-box--undecorated': _undecorated,
				...props
			}: InputProps<HTMLInputElement> & { 'filter'?: string; 'rcx-input-box--undecorated'?: boolean }) => (
				<Input
					undecorated
					className='rcx-select__focus rcx-select__filter'
					placeholder={placeholder}
					value={filter}
					onChange={(e: ChangeEvent<HTMLInputElement>) => {
						setFilter(e.currentTarget.value);
					}}
					{...props}
				/>
			),
		[placeholder, setFilter],
	);

	return <PaginatedSelect placeholder={undefined} filter={filter} options={options} {...props} anchor={anchor} />;
};

export default PaginatedSelectFiltered;
