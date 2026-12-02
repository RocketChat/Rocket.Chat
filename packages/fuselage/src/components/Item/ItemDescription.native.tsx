import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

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

const ItemDescription = ({ is, inline, truncate = true, size = 'default', className: _className, ...props }: ItemDescriptionProps) => (
	<Box
		is={is ?? (inline ? 'span' : 'div')}
		{...props}
		fontScale={size === 'large' ? 'p2' : 'c1'}
		color='secondary-info'
		flexGrow={1}
		flexShrink={1}
		minWidth={0}
		{...(truncate && { overflow: 'hidden' })}
	/>
);

export default ItemDescription;
