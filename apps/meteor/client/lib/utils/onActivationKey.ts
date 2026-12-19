import type { KeyboardEvent } from 'react';

/**
 * Activates a focused element with Enter or Space, as a button does. Keys pressed on a control inside the element
 * belong to that control and are left alone.
 */
export const onActivationKey =
	(activate: () => void) =>
	(event: KeyboardEvent<HTMLElement>): void => {
		if (event.target !== event.currentTarget || !['Enter', ' '].includes(event.key)) {
			return;
		}

		event.preventDefault();
		activate();
	};
