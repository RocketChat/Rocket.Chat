import { mergeRefs } from '../../helpers/mergeRefs.js';
import type { FieldProps } from '../InputBox/InputField.js';
import InputField from '../InputBox/InputField.js';
import { useInputValidity } from '../InputBox/useInputValidity.js';

export type AutoCompleteInputProps = FieldProps<HTMLInputElement>;

/** The field of an autocomplete, after the chips of the options selected in it. */
function AutoCompleteInput({ ref, className, ...props }: AutoCompleteInputProps) {
	const [validity, validityRef] = useInputValidity(undefined);

	return (
		<InputField
			{...props}
			ref={mergeRefs(ref, validityRef)}
			className={['rcx-autocomplete__input', className].filter(Boolean).join(' ')}
			validity={validity}
			box='bare'
			modifiers={['undecorated']}
			last
		/>
	);
}

export default AutoCompleteInput;
