import { useRef } from 'react';

import type { ScrollEdges } from './ScrollArea.contract';

/** Hands on the edges it is given only when they differ from the last ones. */
export const useEdgesReport = (onEdgesChange: ((edges: ScrollEdges) => void) | undefined) => {
	const lastRef = useRef<ScrollEdges>(undefined);

	return (edges: ScrollEdges) => {
		const last = lastRef.current;

		if (last && last.top === edges.top && last.bottom === edges.bottom && last.left === edges.left && last.right === edges.right) {
			return;
		}

		lastRef.current = edges;
		onEdgesChange?.(edges);
	};
};
