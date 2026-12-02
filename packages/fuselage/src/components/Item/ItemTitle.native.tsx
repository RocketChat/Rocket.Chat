import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';
import { useEffect, useId } from 'react';

import { useItemContext } from './ItemContext';
import { Box } from '../Box';

export type ItemTitleProps = {
	is?: ElementType;
	truncate?: boolean;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const ItemTitle = ({ is: Tag = 'div', id: propId, truncate = true, className: _className, ...props }: ItemTitleProps) => {
	const generatedId = useId();
	const id = propId ?? generatedId;
	const { registerTitle } = useItemContext();

	useEffect(() => registerTitle(id), [id, registerTitle]);

	return <Box is={Tag} {...props} id={id} flexGrow={1} flexShrink={1} minWidth={0} withTruncatedText={truncate} />;
};

export default ItemTitle;
