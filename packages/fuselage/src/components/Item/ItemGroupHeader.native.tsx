import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import { Box } from '../Box';
import type { ItemInset } from './types';

export type ItemGroupHeaderProps = {
	is?: ElementType;
	inset?: ItemInset;
	insetBlock?: ItemInset;
	sticky?: boolean;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const ItemGroupHeader = ({
	is = 'div',
	inset: _inset,
	insetBlock: _insetBlock,
	sticky: _sticky,
	className: _className,
	...props
}: ItemGroupHeaderProps) => <Box is={is} {...props} flexDirection='row' alignItems='center' />;

export default ItemGroupHeader;
