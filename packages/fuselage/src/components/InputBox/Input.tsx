import type { FieldElement, FieldProps } from './InputField.js';
import InputField from './InputField.js';
import { useInputValidity } from './useInputValidity.js';
import { mergeRefs } from '../../helpers/mergeRefs.js';

export type InputProps<T extends FieldElement> = FieldProps<T> & {
	/** Leaves the outline out, for a field that sits inside the box of another control. */
	undecorated?: boolean;
};

/** A field without the addons of an input box. */
function Input<T extends FieldElement>({ ref, undecorated, ...props }: InputProps<T>) {
	const [validity, validityRef] = useInputValidity(undefined);

	return (
		<InputField
			{...props}
			ref={mergeRefs(ref, validityRef)}
			validity={validity}
			box={undecorated ? 'bare' : 'regular'}
			modifiers={undecorated ? ['undecorated'] : []}
		/>
	);
}

export default Input;
