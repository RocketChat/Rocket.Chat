import type { DisplayContract } from '../../types/Display.contract.js';
import type { IconProps } from '../Icon/index.js';

export type ChevronContract = Omit<DisplayContract, 'children'> & {
	size?: IconProps['size'];
	up?: boolean;
	right?: boolean;
	left?: boolean;
	down?: boolean;
	/** Declared but unused: the chevron does not read it. */
	top?: boolean;
	/** Declared but unused: the chevron does not read it. */
	bottom?: boolean;
	/**
	 * Where it sits: centered on the cross axis of a flex row by default, at its `start` for a row whose text can wrap, or
	 * on the `middle` of a line of text, for a chevron inside a button.
	 */
	align?: 'center' | 'start' | 'middle';
};
