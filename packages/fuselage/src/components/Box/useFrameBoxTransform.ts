import type { UIEventHandler } from 'react';

import { useBoxTransform, type BoxTransformProps } from './BoxTransforms.js';
import { useStylingProps } from './useStylingProps.js';

type FrameTransformProps = {
	className: string;
	onScroll?: UIEventHandler<HTMLElement>;
};

/** The transformed props without the ones the frame states itself. */
const withoutOwned = (props: BoxTransformProps, owned: BoxTransformProps): BoxTransformProps => {
	const rest: Record<string, unknown> = { ...props };
	for (const [key, value] of Object.entries(owned)) {
		if (value !== undefined) {
			delete rest[key];
		}
	}
	return rest as BoxTransformProps;
};

/**
 * What a wrapper like `Scrollable`, `Margins` or `FlexItem` hands the first Box below it, for a frame that sits where that
 * Box used to: the class name, the scroll handler, and the styling props as a class name of their own. The frame takes
 * them, and renders `BoxTransforms` cleared so no Box inside it takes them again.
 *
 * `owned` is the layout the frame states itself, as the Box took it: a wrapper that only sets what the Box left unset,
 * like `FlexContainer`, leaves it to the frame.
 */
export const useFrameBoxTransform = (props: FrameTransformProps, owned?: BoxTransformProps): FrameTransformProps => {
	const transform = useBoxTransform();
	const transformed: BoxTransformProps = transform ? transform({ ...owned, ...props }) : props;
	const { className, onScroll } = useStylingProps(owned ? withoutOwned(transformed, owned) : transformed);
	return { className: className ?? '', onScroll };
};
