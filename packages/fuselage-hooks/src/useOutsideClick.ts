import type { RefObject } from 'react';
import { useEffect } from 'react';

import { useStableCallback } from './useStableCallback.js';

/**
 * Hook to verify if the user clicked outside the element.
 * @param elements - array of ref elements
 * @param cb - the callback to call when the user clicked outside
 * @public
 */
export function useOutsideClick<T extends Element>(elements: RefObject<T | null>[], cb: (e: MouseEvent) => void): void {
	const handleClickOutside = useStableCallback(function handleClickOutside(event: MouseEvent): void {
		if (!event) {
			return;
		}

		const mountedElements = elements.map((ref) => ref.current).filter((element): element is T => element != null);

		if (
			(elements.length === 0 || mountedElements.length > 0) &&
			mountedElements.every((element) => !element.contains(event.target as Node))
		) {
			return cb(event);
		}
	});

	useEffect(() => {
		document.addEventListener('mousedown', handleClickOutside);
		return (): void => {
			document.removeEventListener('mousedown', handleClickOutside);
		};
	}, [handleClickOutside]);
}
