import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';
import { useEffect, useId } from 'react';

import { useItemContext } from './ItemContext';
import { Box } from '../Box';

export type ItemIconProps = {
	is?: ElementType;
	label?: string;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is' | 'label'> &
	RefAttributes<HTMLElement>;

const ItemIcon = ({ is: Tag = 'div', label, id: propId, className: _className, ...props }: ItemIconProps) => {
	const generatedId = useId();
	const id = propId ?? generatedId;
	const { registerDescription } = useItemContext();

	useEffect(() => {
		if (!label) {
			return undefined;
		}

		return registerDescription(id);
	}, [id, label, registerDescription]);

	const a11yProps = label ? { 'role': 'img', 'aria-label': label } : { 'aria-hidden': true };

	return <Box is={Tag} {...a11yProps} {...props} id={id} alignItems='center' justifyContent='center' flexShrink={0} flexGrow={0} />;
};

export default ItemIcon;
