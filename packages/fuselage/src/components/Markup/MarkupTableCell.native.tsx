import { useContext } from 'react';
import { Text, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';

import type { MarkupTableCellContract } from './Markup.contract';
import { MarkupTableColumnContext, MarkupTableNativeContext, MarkupTableRowPlaceContext } from './MarkupTable.native';

export type MarkupTableCellProps = MarkupTableCellContract & { id?: string; className?: string };

const textAligns = { start: 'left', center: 'center', end: 'right' } as const;

/** A cell of a table of rendered Markdown: a column header in the table's header row. */
const MarkupTableCell = ({ align = 'start', children, testID }: MarkupTableCellProps) => {
	const { colors, widths, report } = useContext(MarkupTableNativeContext);
	const row = useContext(MarkupTableRowPlaceContext);
	const column = useContext(MarkupTableColumnContext);

	return (
		<View
			testID={testID}
			onLayout={(event: LayoutChangeEvent) => report(column.index, event.nativeEvent.layout.width)}
			style={{
				width: widths[column.index],
				minWidth: 60,
				maxWidth: 324,
				paddingHorizontal: 12,
				paddingVertical: 8,
				borderColor: colors.stroke.light,
				borderRightWidth: column.last ? 0 : 1,
				borderBottomWidth: row.last ? 0 : 1,
				backgroundColor: row.header ? colors.surface.neutral : undefined,
			}}
		>
			<Text
				style={{
					fontSize: 14,
					lineHeight: 20,
					fontWeight: row.header ? '700' : '400',
					color: row.header ? colors.font.titlesLabels : colors.font.default,
					textAlign: textAligns[align],
				}}
			>
				{children}
			</Text>
		</View>
	);
};

export default MarkupTableCell;
