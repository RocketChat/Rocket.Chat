import type { ReactNode } from 'react';

import type { TestAttributes } from '../../types/Attributes.contract';

/** Which edges of the content are in view: all four when it fits. */
export type ScrollEdges = {
	top: boolean;
	bottom: boolean;
	left: boolean;
	right: boolean;
};

/** A box that scrolls the content that does not fit in it. */
export type ScrollAreaContract = TestAttributes & {
	/** The axis the content scrolls along: from top to bottom unless stated. React Native scrolls only one. */
	direction?: 'vertical' | 'horizontal';
	/** Called on the first scroll, and then whenever the content reaches or leaves an edge. */
	onEdgesChange?: (edges: ScrollEdges) => void;
	children?: ReactNode;
};
