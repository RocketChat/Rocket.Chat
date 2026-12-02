import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';

import { Box } from '../Box';

export type ItemActionsProps = {
	is?: ElementType;
	reveal?: 'always' | 'hover';
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const ItemActions = ({ is = 'div', reveal: _reveal, className: _className, ...props }: ItemActionsProps) => (
	<Box is={is} {...props} flexDirection='row' alignItems='center' flexShrink={0} />
);

export default ItemActions;
