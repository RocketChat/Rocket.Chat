import type { RefCallback } from 'react';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import { isElementDisabled, observeFieldsets } from '../../helpers/fieldsetDisabled.js';

/**
 * Whether an element is disabled, by its own `disabled` or by a disabled fieldset around it, as the page reports it,
 * also when only the fieldset changes.
 */
export const useElementDisabled = (initial: boolean): [boolean, RefCallback<Element>] => {
	const [disabled, setDisabled] = useState(initial);
	// The element the ref is on, read back after each render
	const elementRef = useRef<Element | null>(null);

	// oxlint-disable-next-line react-hooks/exhaustive-deps -- the element's own `disabled` and the fieldsets around it can change in any render, and the setter keeps the state when nothing did
	useLayoutEffect(() => {
		if (elementRef.current) {
			setDisabled(isElementDisabled(elementRef.current));
		}
	});

	const ref = useCallback((element: Element) => {
		elementRef.current = element;
		const stopObserving = observeFieldsets(element, () => setDisabled(isElementDisabled(element)));

		return () => {
			stopObserving();
			elementRef.current = null;
		};
	}, []);

	return [disabled, ref];
};
