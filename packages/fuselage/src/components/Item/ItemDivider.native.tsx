import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import { Box } from '../Box';
import type { ItemInset } from './types';

export type ItemDividerProps = {
	is?: ElementType;
	inset?: ItemInset;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const ItemDivider = ({ is = 'div', inset: _inset, className: _className, ...props }: ItemDividerProps) => (
	<Box is={is} {...props} height={1} />
);

export default ItemDivider;
