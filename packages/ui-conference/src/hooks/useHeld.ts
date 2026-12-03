import type { FocusEvent } from 'react';
import { useState } from 'react';

type HeldHandlers<T extends HTMLElement> = {
	onPointerEnter: () => void;
	onPointerLeave: () => void;
	onFocus: (event: FocusEvent<T>) => void;
	onBlur: (event: FocusEvent<T>) => void;
};

/**
 * Whether someone is busy with an element: the pointer is over it, or they brought the keyboard's focus into it.
 * Focus a click leaves behind does not count, or the element would stay held once the pointer is gone.
 */
export const useHeld = <T extends HTMLElement>(): [held: boolean, handlers: HeldHandlers<T>] => {
	const [hovered, setHovered] = useState(false);
	const [focused, setFocused] = useState(false);

	const handlers: HeldHandlers<T> = {
		onPointerEnter: () => setHovered(true),
		onPointerLeave: () => setHovered(false),
		onFocus: (event) => setFocused(event.target.matches(':focus-visible')),
		onBlur: (event) => {
			if (!event.currentTarget.contains(event.relatedTarget)) {
				setFocused(false);
			}
		},
	};

	return [hovered || focused, handlers];
};
