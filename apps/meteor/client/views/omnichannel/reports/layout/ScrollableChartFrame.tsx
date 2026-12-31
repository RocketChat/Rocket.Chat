import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type ScrollableChartFrameProps = {
	maxWidth?: string | number;
	/** In pixels: the height of the visible area. */
	height: number;
	/** In pixels: the height the chart needs to draw every bar; taller than `height`, the frame scrolls. */
	contentHeight: number;
	children: ReactNode;
};

/**
 * Gives a responsive chart the room it needs, scrolling it inside a fixed height when it is taller.
 */
const ScrollableChartFrame = ({ maxWidth, height, contentHeight, children }: ScrollableChartFrameProps) => (
	<Box maxWidth={maxWidth} height={height} overflowY='auto'>
		<Box position='relative' height={Math.max(contentHeight, height)} padding='x8' overflow='hidden'>
			{children}
		</Box>
	</Box>
);

export default ScrollableChartFrame;
