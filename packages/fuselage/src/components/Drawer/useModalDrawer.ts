import { ariaHideOutside } from '@react-aria/overlays';
import type { RefCallback } from 'react';
import { useCallback, useLayoutEffect, useRef } from 'react';

const findControls = (node: HTMLElement): Element[] => {
	if (!node.id) {
		return [];
	}

	return Array.from(node.ownerDocument.querySelectorAll('[aria-controls]')).filter((element) =>
		element.getAttribute('aria-controls')?.split(/\s+/).includes(node.id),
	);
};

/**
 * Makes an open overlay drawer modal: it takes the focus, hides everything outside it from assistive technologies but
 * the controls that name it in `aria-controls`, closes on Escape, and gives the focus back to where it was when it
 * closes.
 */
export const useModalDrawer = (active: boolean, onDismiss: () => void): RefCallback<HTMLElement> => {
	const dismiss = useRef(onDismiss);
	useLayoutEffect(() => {
		dismiss.current = onDismiss;
	});

	return useCallback(
		(node: HTMLElement) => {
			if (!active) {
				return () => undefined;
			}

			const view = node.ownerDocument.defaultView;
			const previous = node.ownerDocument.activeElement;

			// A hidden element takes no focus, and the drawer stays hidden until its slide has started: try on each frame
			// until it takes it
			let focusFrame: number | undefined;
			const takeFocus = (attempts: number) => {
				if (node.contains(node.ownerDocument.activeElement)) {
					return;
				}
				node.focus({ preventScroll: true });
				if (node.ownerDocument.activeElement !== node && attempts > 0) {
					focusFrame = view?.requestAnimationFrame(() => takeFocus(attempts - 1));
				}
			};
			takeFocus(10);

			const showOutside = ariaHideOutside([node, ...findControls(node)]);

			const handleKeyDown = (event: KeyboardEvent) => {
				if (event.key !== 'Escape' || event.defaultPrevented) {
					return;
				}
				event.preventDefault();
				dismiss.current();
			};
			node.addEventListener('keydown', handleKeyDown);

			return () => {
				if (focusFrame !== undefined) {
					view?.cancelAnimationFrame(focusFrame);
				}
				node.removeEventListener('keydown', handleKeyDown);
				showOutside();

				// Once the focus scope inside the drawer has let it go, or it would pull the focus back in
				view?.requestAnimationFrame(() => {
					const current = node.ownerDocument.activeElement;
					const focusLeft = !current || current === node.ownerDocument.body || node.contains(current);
					if (focusLeft && previous instanceof view.HTMLElement && previous.isConnected) {
						previous.focus({ preventScroll: true });
					}
				});
			};
		},
		[active],
	);
};
