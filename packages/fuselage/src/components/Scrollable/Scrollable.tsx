import type { PropsWithChildren } from 'react';
import { useCallback } from 'react';

import { appendClassName } from '../../helpers/appendClassName';
import { useScrollEdges } from '../../primitives/ScrollArea/useScrollEdges';
import { BoxTransforms, useComposedBoxTransform } from '../Box/BoxTransforms';
import type { BoxTransformProps } from '../Box/BoxTransforms';

export type ScrollableProps = PropsWithChildren<{
	horizontal?: boolean;
	vertical?: boolean;
	smooth?: boolean;
	onScrollContent?: (touching: { top: boolean }) => void;
}>;

/**
 * Add scroll capability to the wrapped component.
 */
const Scrollable = ({ children, horizontal, vertical, smooth, onScrollContent }: ScrollableProps) => {
	const handleScroll = useScrollEdges(onScrollContent);

	const className = [
		'rcx-scrollable',
		(horizontal && 'rcx-scrollable--horizontal') || (vertical && 'rcx-scrollable--vertical') || 'rcx-scrollable--both',
		smooth && 'rcx-scrollable--smooth',
	]
		.filter(Boolean)
		.join(' ');

	const transformFn = useCallback(
		(boxProps: BoxTransformProps) => {
			boxProps.className = appendClassName(boxProps.className, className);

			if (handleScroll && boxProps.onScroll === undefined) {
				boxProps.onScroll = handleScroll;
			}

			return boxProps;
		},
		[className, handleScroll],
	);

	return <BoxTransforms.Provider value={useComposedBoxTransform(transformFn)}>{children}</BoxTransforms.Provider>;
};

export default Scrollable;
