import type { Ref } from 'react';

import type { Handle } from '../../types/Attributes.contract';

/** A field the user types text in. */
export type TextFieldContract = {
	/** The kind of text it takes, which the keyboard of a touch screen adapts to: any text unless stated. */
	type?: 'text' | 'search' | 'email' | 'url' | 'tel' | 'number' | 'password';
	value?: string;
	defaultValue?: string;
	placeholder?: string;
	disabled?: boolean;
	/** Shows its value, which can be selected and not changed. */
	readOnly?: boolean;
	autoFocus?: boolean;
	ref?: Ref<Handle>;
};
