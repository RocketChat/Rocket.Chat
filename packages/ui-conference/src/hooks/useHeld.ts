import type { FocusEvent } from 'react';
import { useState } from 'react';

type HeldHandlers<T extends HTMLElement> = {
	onPointerEnter: () => void;
	onPointerLeave: () => void;
	onFocus: () => void;
	onBlur: (event: FocusEvent<T>) => void;
};

/** Whether someone is busy with an element: the pointer is over it, or focus is inside it. */
export const useHeld = <T extends HTMLElement>(): [held: boolean, handlers: HeldHandlers<T>] => {
	const [hovered, setHovered] = useState(false);
	const [focused, setFocused] = useState(false);

	const handlers: HeldHandlers<T> = {
		onPointerEnter: () => setHovered(true),
		onPointerLeave: () => setHovered(false),
		onFocus: () => setFocused(true),
		onBlur: (event) => {
			if (!event.currentTarget.contains(event.relatedTarget)) {
				setFocused(false);
			}
		},
	};

	return [hovered || focused, handlers];
};
