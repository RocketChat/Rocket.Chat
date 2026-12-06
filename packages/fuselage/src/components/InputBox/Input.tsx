import { useMergedRefs } from '@rocket.chat/fuselage-hooks';
import { useRef } from 'react';

import type { FieldElement, FieldProps } from './InputField';
import InputField from './InputField';
import { useInputValidity } from './useInputValidity';

export type InputProps<T extends FieldElement> = FieldProps<T> & {
	/** Leaves the outline out, for a field that sits inside the box of another control. */
	undecorated?: boolean;
};

/** A field without the addons of an input box. */
function Input<T extends FieldElement>({ ref, undecorated, ...props }: InputProps<T>) {
	const innerRef = useRef<T>(null);
	const mergedRef = useMergedRefs(ref, innerRef);
	const validity = useInputValidity(innerRef, undefined);

	return (
		<InputField
			{...props}
			ref={mergedRef}
			validity={validity}
			box={undecorated ? 'bare' : 'regular'}
			modifiers={undecorated ? ['undecorated'] : []}
		/>
	);
}

export default Input;
