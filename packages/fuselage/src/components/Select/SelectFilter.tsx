import { use, useLayoutEffect } from 'react';

import { SelectWrapperContext } from './SelectWrapperContext.js';
import { mergeRefs } from '../../helpers/mergeRefs.js';
import type { FieldProps } from '../InputBox/InputField.js';
import InputField from '../InputBox/InputField.js';
import { useInputValidity } from '../InputBox/useInputValidity.js';

export type SelectFilterProps = FieldProps<HTMLInputElement>;

/** The field of a filtered select, where its options are filtered by what is typed. */
function SelectFilter({ ref, className, ...props }: SelectFilterProps) {
	const [validity, validityRef] = useInputValidity(undefined);
	const { collapsed, reportField } = use(SelectWrapperContext);

	useLayoutEffect(() => {
		reportField(validity.disabled ? 'disabled' : 'enabled');
		return () => reportField(undefined);
	}, [reportField, validity.disabled]);

	return (
		<InputField
			{...props}
			ref={mergeRefs(ref, validityRef)}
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
