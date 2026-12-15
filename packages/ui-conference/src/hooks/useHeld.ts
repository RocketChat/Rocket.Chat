import type { RefCallback } from 'react';
import { useCallback, useState } from 'react';

/**
 * Whether someone is busy with an element: the pointer is over it, or they brought the keyboard's focus into it.
 * Focus a click leaves behind does not count, or the element would stay held once the pointer is gone.
 */
export const useHeld = (): [ref: RefCallback<HTMLElement>, held: boolean] => {
	const [held, setHeld] = useState(false);

	const ref = useCallback((node: HTMLElement) => {
		const { ownerDocument } = node;
		let hovered: Node | null = null;
		let focused = false;
		let reported = false;

		const update = () => {
			if (reported !== (hovered !== null || focused)) {
				reported = !reported;
				setHeld(reported);
			}
		};

		const handlePointerOver = (event: PointerEvent) => {
			hovered = event.target as Node | null;
			update();
		};

		const handlePointerOut = (event: PointerEvent) => {
			if (!node.contains(event.relatedTarget as Node | null)) {
				hovered = null;
				update();
			}
		};

		const handleFocusIn = () => {
			focused = !!ownerDocument.activeElement?.matches(':focus-visible');
			update();
		};

		const handleFocusOut = (event: FocusEvent) => {
			if (!node.contains(event.relatedTarget as Node | null)) {
				focused = false;
				update();
			}
		};

		// Removing what the pointer or the focus was on does not always fire an event saying they left.
		const removals = new MutationObserver(() => {
			hovered = node.contains(hovered) ? hovered : null;
			focused &&= node.contains(ownerDocument.activeElement);
			update();
		});

		removals.observe(node, { childList: true, subtree: true });
		node.addEventListener('pointerover', handlePointerOver);
		node.addEventListener('pointerout', handlePointerOut);
		node.addEventListener('focusin', handleFocusIn);
		node.addEventListener('focusout', handleFocusOut);

		return () => {
			removals.disconnect();
			node.removeEventListener('pointerover', handlePointerOver);
			node.removeEventListener('pointerout', handlePointerOut);
			node.removeEventListener('focusin', handleFocusIn);
			node.removeEventListener('focusout', handleFocusOut);
			setHeld(false);
		};
	}, []);

	return [ref, held];
};
