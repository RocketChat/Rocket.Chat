import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import { Box } from '../Box';

export type ItemRowProps = {
	is?: ElementType;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const ItemRow = ({ is = 'div', className: _className, ...props }: ItemRowProps) => (
	<Box is={is} {...props} flexDirection='row' alignItems='center' gap='x4' minWidth={0} />
);

export default ItemRow;
