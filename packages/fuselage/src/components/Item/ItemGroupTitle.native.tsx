import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';
import { useEffect, useId } from 'react';

import { Box } from '../Box';
import { useItemGroupContext } from './ItemGroupContext';

export type ItemGroupTitleProps = {
	is?: ElementType;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const ItemGroupTitle = ({ is = 'div', id: propId, className: _className, ...props }: ItemGroupTitleProps) => {
	const generatedId = useId();
	const id = propId ?? generatedId;
	const { registerTitle } = useItemGroupContext();

	useEffect(() => registerTitle(id), [id, registerTitle]);

	return <Box is={is} {...props} id={id} fontScale='c2' color='secondary-info' />;
};

export default ItemGroupTitle;
