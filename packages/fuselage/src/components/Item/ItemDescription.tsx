import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import { cx, cxx } from '../../helpers/composeClassNames';
import { Box } from '../Box';

export type ItemDescriptionProps = {
	is?: ElementType;
	/**
	 * Places the description right after the title, as with a username after a name.
	 * In narrow lists it moves to its own line.
	 */
	inline?: boolean;
	/**
	 * Set to `false` to wrap long text instead of ending it in an ellipsis.
	 */
	truncate?: boolean;
	/**
	 * `large` uses the title's text size, for a status or any line that should read as much as the title.
	 */
	size?: 'default' | 'large';
} & Omit<AllHTMLAttributes<HTMLElement>, 'is' | 'size'> &
	RefAttributes<HTMLElement>;

/**
 * The secondary line of an `Item`, such as a last message preview or a username.
 */
const ItemDescription = ({ is, inline, truncate = true, size = 'default', className, ...props }: ItemDescriptionProps) => {
	const tag = is ?? (inline ? 'span' : 'div');

	return (
		<Box
			is={tag}
			{...props}
			className={cx(cxx('rcx-item__description')({ inline: !!inline, wrap: !truncate, large: size === 'large' }), className)}
		/>
	);
};

export default ItemDescription;
