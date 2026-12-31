import { cloneElement, isValidElement } from 'react';
import type { ReactElement, Ref } from 'react';
import { Pressable as NativePressable } from 'react-native';

import { mapAccessibilityAttributes } from '../../helpers/mapAccessibilityAttributes';
import { mapPressHandlers } from '../../helpers/mapPressHandlers';
import type { Handle } from '../../types/Attributes.contract';
import { hasStateLook } from './hasStateLook';
import type { PressableContract } from './Pressable.contract';

export type PressableProps = PressableContract & {
	press: {
		/** The web alias of `onPress`; React Native has no click event to hand it. */
		onClick?: () => void;
		onPointerDown?: () => void;
		onPointerUp?: () => void;
	};
	/** The frame is drawn as the pressable, so that its own size and position are what takes the press. */
	frame?: boolean;
	/** The pressable itself, when somebody listens to it. */
	ref?: Ref<Handle>;
};

/**
 * Makes the frame it wraps pressable: the web-style handlers of `press` become the press events of React Native's `Pressable`, and a
 * part nobody listens to stays unwrapped.
 *
 * It costs one extra native node, unless the frame takes the press itself. A frame that looks different while it is hovered, focused or
 * pressed hears the press too, because it takes the touch before the pressable around it does.
 */
export const Pressable = ({ press, children, text, frame, ref }: PressableProps) => {
	const handlers = mapPressHandlers(press);

	if (!Object.keys(handlers).length) {
		return <>{children}</>;
	}

	const pressable: Record<string, unknown> = { ...handlers, ...mapAccessibilityAttributes(press) };

	if (press.disabled !== undefined) {
		pressable.disabled = press.disabled;
	}

	if (ref) {
		pressable.ref = ref;
	}

	if (text && isValidElement(children)) {
		return cloneElement(children, pressable);
	}

	if (frame && isValidElement<{ render?: ReactElement }>(children)) {
		return cloneElement(children, { render: <NativePressable {...pressable} /> });
	}

	const hears = isValidElement(children) && hasStateLook(children.type) && !press.disabled;

	return <NativePressable {...pressable}>{hears ? cloneElement(children, handlers) : children}</NativePressable>;
};
