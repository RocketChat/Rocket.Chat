import { ScrollView } from 'react-native';

import type { ScrollAreaContract, ScrollEdges } from './ScrollArea.contract';
import { useEdgesReport } from './useEdgesReport';

export type { ScrollAreaContract, ScrollEdges } from './ScrollArea.contract';

export type ScrollAreaProps = ScrollAreaContract;

type Size = { width: number; height: number };

type ScrollEvent = { nativeEvent: { contentOffset: { x: number; y: number }; contentSize: Size; layoutMeasurement: Size } };

// The end of the content can stop a fraction of a pixel short of the edge, and iOS pulls the content past both ends
const getEdges = ({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }: ScrollEvent): ScrollEdges => ({
	top: contentOffset.y <= 0,
	bottom: contentOffset.y + layoutMeasurement.height > contentSize.height - 1,
	left: contentOffset.x <= 0,
	right: contentOffset.x + layoutMeasurement.width > contentSize.width - 1,
});

/** A box that scrolls the content that does not fit in it, along one axis. */
export const ScrollArea = ({ direction = 'vertical', onEdgesChange, testID, children }: ScrollAreaProps) => {
	const report = useEdgesReport(onEdgesChange);

	return (
		<ScrollView
			horizontal={direction === 'horizontal'}
			showsHorizontalScrollIndicator={false}
			testID={testID}
			onScroll={onEdgesChange && ((event: ScrollEvent) => report(getEdges(event)))}
			scrollEventThrottle={16}
		>
			{children}
		</ScrollView>
	);
};
