import type { UIEventHandler } from 'react';

import { useBoxTransform } from './BoxTransforms';
import { useStylingProps } from './useStylingProps';

type FrameTransformProps = {
	className: string;
	onScroll?: UIEventHandler<HTMLElement>;
};

/**
 * What a wrapper like `Scrollable`, `Margins` or `FlexItem` hands the first Box below it, for a frame that sits where that
 * Box used to: the class name, the scroll handler, and the styling props as a class name of their own. The frame takes
 * them, and renders `BoxTransforms` cleared so no Box inside it takes them again.
 */
export const useFrameBoxTransform = (props: FrameTransformProps): FrameTransformProps => {
	const transform = useBoxTransform();
	const transformed: FrameTransformProps = transform ? transform({ ...props }) : props;
	const { className, onScroll } = useStylingProps(transformed);
	return { className, onScroll };
};
