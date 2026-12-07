import type { RefObject } from 'react';
import { useLayoutEffect, useState } from 'react';

/**
 * Whether an element is disabled, by its own `disabled` or by a disabled element around it like a fieldset, as the
 * page reports it after each render.
 */
export const useElementDisabled = (ref: RefObject<Element | null>, initial: boolean): boolean => {
	const [disabled, setDisabled] = useState(initial);

	// oxlint-disable-next-line react-hooks/exhaustive-deps -- the element's ancestors can change in any render, and the setter keeps the state when nothing did
	useLayoutEffect(() => {
		setDisabled(Boolean(ref.current?.matches(':disabled, :disabled *')));
	});

	return disabled;
};
