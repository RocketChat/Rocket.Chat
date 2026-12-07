import { mergeRefs } from '../../helpers/mergeRefs';
import type { FieldProps } from '../InputBox/InputField';
import InputField from '../InputBox/InputField';
import { useInputValidity } from '../InputBox/useInputValidity';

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
