import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useCallback, useRef } from 'react';

/**
 * Returns a callback ref that calls `onResize` when the width or the height of the element changes. The size that the
 * element has when the ref binds is not a change.
 */
export const useOnElementResize = (onResize: () => void) => {
	const handleResize = useStableCallback(onResize);
	const cleanupRef = useRef<(() => void) | null>(null);

	return useCallback(
		(node: HTMLElement | null) => {
			cleanupRef.current?.();
			cleanupRef.current = null;
			if (!node) return;

			const sizeOf = () => `${node.clientWidth}x${node.clientHeight}`;
			let size = sizeOf();
			const observer = new ResizeObserver(() => {
				if (sizeOf() === size) return;
				size = sizeOf();
				handleResize();
			});
			observer.observe(node, { box: 'border-box' });
			cleanupRef.current = () => observer.disconnect();
		},
		[handleResize],
	);
};
