import { useMergedRefs } from '@rocket.chat/fuselage-hooks';
import { useRef } from 'react';

import type { FieldProps } from '../InputBox/InputField';
import InputField from '../InputBox/InputField';
import { useInputValidity } from '../InputBox/useInputValidity';

export type AutoCompleteInputProps = FieldProps<HTMLInputElement>;

/** The field of an autocomplete, after the chips of the options selected in it. */
function AutoCompleteInput({ ref, className, ...props }: AutoCompleteInputProps) {
	const innerRef = useRef<HTMLInputElement>(null);
	const mergedRef = useMergedRefs(ref, innerRef);
	const validity = useInputValidity(innerRef, undefined);

	return (
		<InputField
			{...props}
			ref={mergedRef}
			className={['rcx-autocomplete__input', className].filter(Boolean).join(' ')}
			validity={validity}
			box='bare'
			modifiers={['undecorated']}
			last
		/>
	);
}

export default AutoCompleteInput;
