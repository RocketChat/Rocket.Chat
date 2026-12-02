import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import { Box } from '../Box';

export type ItemMediaProps = {
	is?: ElementType;
	variant?: 'default' | 'icon';
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const ItemMedia = ({ is = 'div', variant = 'default', className: _className, ...props }: ItemMediaProps) => (
	<Box
		is={is}
		{...props}
		alignItems='center'
		justifyContent='center'
		flexShrink={0}
		flexGrow={0}
		{...(variant === 'icon' && { width: 20, height: 20 })}
	/>
);

export default ItemMedia;
