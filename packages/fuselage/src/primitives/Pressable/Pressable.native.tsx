import { cloneElement, isValidElement } from 'react';
import type { AriaAttributes, ReactNode, Ref } from 'react';
import { Pressable as NativePressable } from 'react-native';

import { mapAccessibilityAttributes } from '../../helpers/mapAccessibilityAttributes';
import { mapPressHandlers } from '../../helpers/mapPressHandlers';
import type { ActionAccessibilityAttributes, Handle, LongPressEvents, PressEvents } from '../../types/Attributes.contract';

export type PressableProps = {
	press: PressEvents &
		LongPressEvents &
		ActionAccessibilityAttributes &
		Pick<AriaAttributes, 'aria-checked'> & {
			/** The web alias of `onPress`; React Native has no click event to hand it. */
			onClick?: () => void;
			onPointerDown?: () => void;
			onPointerUp?: () => void;
			disabled?: boolean;
			testID?: string;
		};
	children: ReactNode;
	/** The frame is a text frame, which takes the press itself: React Native's `Pressable` cannot sit inside text. */
	text?: boolean;
	/** The pressable itself, when somebody listens to it. */
	ref?: Ref<Handle>;
};

/**
 * Makes the frame it wraps pressable: the web-style handlers of `press` become the press events of React Native's `Pressable`, and a
 * part nobody listens to stays unwrapped.
 *
 * It costs one extra native node, and the frame's hover, focus and pressed visuals are not visible to it; handing the
 * frame a `pressed` signal is out of scope.
 */
export const Pressable = ({ press, children, text, ref }: PressableProps) => {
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

	return <NativePressable {...pressable}>{children}</NativePressable>;
};
