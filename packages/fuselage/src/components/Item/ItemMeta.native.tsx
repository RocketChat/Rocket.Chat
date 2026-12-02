import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import { Box } from '../Box';

export type ItemMetaProps = {
	is?: ElementType;
	truncate?: boolean;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const ItemMeta = ({ is = 'span', truncate, className: _className, ...props }: ItemMetaProps) => (
	<Box
		is={is}
		{...props}
		fontScale='c1'
		color='secondary-info'
		flexShrink={truncate ? 1 : 0}
		flexGrow={0}
		{...(truncate && { minWidth: 0 })}
	/>
);

export default ItemMeta;
