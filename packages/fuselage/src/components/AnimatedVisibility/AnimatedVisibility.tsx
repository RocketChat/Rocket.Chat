import type { AnimationEvent, AnimationEventHandler, ReactElement } from 'react';
import { useCallback, useEffect, useState } from 'react';

import { appendClassName } from '../../helpers/appendClassName';
import { patchChildren } from '../../helpers/patchChildren';
import type { BoxProps } from '../Box';

export type VisibilityType = 'hidden' | 'visible' | 'hiding' | 'unhiding' | undefined;

type ClassNameProp = BoxProps['className'];

// A Box child accepts a css function or an array; Box turns those into a class name, so they are kept as an array
const appendAnimation = (current: ClassNameProp, animation: string): ClassNameProp =>
	typeof current === 'function' || Array.isArray(current) ? [...[current].flat(), animation] : appendClassName(current, animation);

export type AnimatedVisibilityProps = {
	/**
	 * An element that forwards `className` and `onAnimationEnd` to the DOM element it renders, which plays the animation; without them, hiding never completes and the element stays mounted.
	 */
	children: ReactElement;
	visibility?: VisibilityType;
};

const AnimatedVisibility = (props: AnimatedVisibilityProps) => {
	const propVisibility = props.visibility || AnimatedVisibility.HIDDEN;

	const [visibility, setVisibility] = useState<VisibilityType>(propVisibility);

	useEffect(() => {
		setVisibility((visibility) => {
			if (propVisibility === AnimatedVisibility.VISIBLE && visibility !== propVisibility) {
				return AnimatedVisibility.UNHIDING;
			}

			if (propVisibility === AnimatedVisibility.HIDDEN && visibility !== propVisibility) {
				return AnimatedVisibility.HIDING;
			}

			return visibility;
		});
	}, [propVisibility]);

	// One class per state, so the child takes a single class of the component's own
	const className = visibility ? `rcx-animated-visibility--${visibility}` : undefined;

	const handleAnimationEnd = useCallback(
		() =>
			setVisibility((visibility) => {
				if (visibility === AnimatedVisibility.HIDING) {
					return AnimatedVisibility.HIDDEN;
				}

				if (visibility === AnimatedVisibility.UNHIDING) {
					return AnimatedVisibility.VISIBLE;
				}

				return visibility;
			}),
		[],
	);

	if (visibility === AnimatedVisibility.HIDDEN) {
		return null;
	}

	return patchChildren(props.children, (childProps: { className?: ClassNameProp; onAnimationEnd?: AnimationEventHandler }) => ({
		...childProps,
		className: className ? appendAnimation(childProps.className, className) : childProps.className,
		onAnimationEnd: (event: AnimationEvent<Element>) => {
			childProps.onAnimationEnd?.(event);
			handleAnimationEnd();
		},
	}));
};

AnimatedVisibility.HIDDEN = 'hidden' as VisibilityType;
AnimatedVisibility.VISIBLE = 'visible' as VisibilityType;
AnimatedVisibility.HIDING = 'hiding' as VisibilityType;
AnimatedVisibility.UNHIDING = 'unhiding' as VisibilityType;

export default AnimatedVisibility;
