import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import type { UIEvent } from 'react';
import { useRef } from 'react';

import type { ScrollEdges } from './ScrollArea.contract';
import { useEdgesReport } from './useEdgesReport';

const getEdges = (element: Element): ScrollEdges => ({
	top: !element.scrollTop,
	bottom: !(element.scrollTop + element.clientHeight - element.scrollHeight),
	left: !element.scrollLeft,
	right: !(element.scrollLeft + element.clientWidth - element.scrollWidth),
});

/** The scroll handler that reports the edges an element touches, or nothing when nobody asks for them. */
export const useScrollEdges = (onEdgesChange: ((edges: ScrollEdges) => void) | undefined) => {
	const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
	const report = useEdgesReport(onEdgesChange);

	const handleScroll = useStableCallback((event: UIEvent<HTMLElement>) => {
		const element = event.currentTarget;

		if (!scrollTimeoutRef.current) {
			report(getEdges(element));
		}

		if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);

		scrollTimeoutRef.current = setTimeout(() => {
			scrollTimeoutRef.current = undefined;
			report(getEdges(element));
		}, 200);
	});

	return onEdgesChange && handleScroll;
};
