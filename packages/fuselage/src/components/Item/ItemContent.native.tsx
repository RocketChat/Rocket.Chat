import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import { Box } from '../Box';

export type ItemContentProps = {
	is?: ElementType;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const ItemContent = ({ is = 'div', className: _className, ...props }: ItemContentProps) => (
	<Box is={is} {...props} flexDirection='column' flexGrow={1} flexShrink={1} flexBasis={0} minWidth={0} />
);

export default ItemContent;
