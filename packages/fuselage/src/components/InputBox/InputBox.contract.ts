import type { ReactNode } from 'react';

/** What an input box takes on every platform, besides the attributes of the field it renders. */
export type InputBoxContract = {
	invisible?: boolean;
	startAddon?: ReactNode;
	endAddon?: ReactNode;
	/** Reduces the end padding so a button in `endAddon` sits flush with the input's edge. */
	endAddonFlush?: boolean;
	multiple?: boolean;
	/** Makes the field invalid, with this text as its validation message. */
	error?: string;
	placeholder?: string;
	/** Shows the value in the color of a placeholder. */
	placeholderVisible?: boolean;
	small?: boolean;
	disabled?: boolean;
};
