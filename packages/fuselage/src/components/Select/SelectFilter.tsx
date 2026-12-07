import { useMergedRefs } from '@rocket.chat/fuselage-hooks';
import { use, useLayoutEffect, useRef } from 'react';

import { SelectWrapperContext } from './SelectWrapperContext';
import type { FieldProps } from '../InputBox/InputField';
import InputField from '../InputBox/InputField';
import { useInputValidity } from '../InputBox/useInputValidity';

export type SelectFilterProps = FieldProps<HTMLInputElement>;

/** The field of a filtered select, where its options are filtered by what is typed. */
function SelectFilter({ ref, className, ...props }: SelectFilterProps) {
	const innerRef = useRef<HTMLInputElement>(null);
	const mergedRef = useMergedRefs(ref, innerRef);
	const validity = useInputValidity(innerRef, undefined);
	const { collapsed, reportField } = use(SelectWrapperContext);

	useLayoutEffect(() => {
		reportField(validity.disabled ? 'disabled' : 'enabled');
		return () => reportField(undefined);
	}, [reportField, validity.disabled]);

	return (
		<InputField
			{...props}
			ref={mergedRef}
			className={['rcx-select__focus rcx-select__filter', className].filter(Boolean).join(' ')}
			validity={validity}
			box='filter'
			control='filter'
			modifiers={['undecorated']}
			collapsed={collapsed}
		/>
	);
}

export default SelectFilter;
