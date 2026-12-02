import type { AllHTMLAttributes, ElementType, RefAttributes } from 'react';
import { useMemo } from 'react';

import { Box } from '../Box';
import { ItemGroupContext } from './ItemGroupContext';
import { useIdRegistry } from './useIdRegistry';

export type ItemGroupProps = {
	is?: ElementType;
	dragging?: boolean;
	dropTarget?: 'available' | 'active';
	dropIndicator?: 'before' | 'after';
	dropDisabled?: boolean;
	dropped?: boolean;
} & Omit<AllHTMLAttributes<HTMLElement>, 'is'> &
	RefAttributes<HTMLElement>;

const ItemGroup = ({
	is = 'div',
	dragging: _dragging,
	dropTarget: _dropTarget,
	dropIndicator: _dropIndicator,
	dropDisabled: _dropDisabled,
	dropped: _dropped,
	className: _className,
	children,
	...props
}: ItemGroupProps) => {
	const [, registerTitle] = useIdRegistry();
	const contextValue = useMemo(() => ({ registerTitle }), [registerTitle]);

	return (
		<ItemGroupContext.Provider value={contextValue}>
			<Box is={is} {...props} flexDirection='column'>
				{children}
			</Box>
		</ItemGroupContext.Provider>
	);
};

export default ItemGroup;
