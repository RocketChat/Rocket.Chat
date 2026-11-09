import { useContext, useEffect, useId, useRef } from 'react';
import { Text, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';

import type { MarkupTableCellContract } from './Markup.contract.js';
import { MarkupTableColumnContext, MarkupTableNativeContext, MarkupTableRowPlaceContext } from './MarkupTable.native.js';

export type MarkupTableCellProps = MarkupTableCellContract & { id?: string; className?: string };

const textAligns = { start: 'left', center: 'center', end: 'right' } as const;
const contentAligns = { start: 'flex-start', center: 'center', end: 'flex-end' } as const;
const paddingInline = 12;

/** A cell of a table of rendered Markdown: a column header in the table's header row. */
const MarkupTableCell = ({ align = 'start', children, testID }: MarkupTableCellProps) => {
	const { colors, widths, report } = useContext(MarkupTableNativeContext);
	const row = useContext(MarkupTableRowPlaceContext);
	const column = useContext(MarkupTableColumnContext);
	const id = useId();
	const borderRight = column.last ? 0 : 1;

	const contentWidth = useRef<number | undefined>(undefined);

	// A cell that stops being last gains a right border without its content moving, so no layout event reports it
	useEffect(() => {
		if (contentWidth.current !== undefined) report(id, column.index, contentWidth.current + 2 * paddingInline + borderRight);
	}, [id, column.index, borderRight, report]);

	useEffect(() => () => report(id, column.index, undefined), [id, column.index, report]);

	return (
		<View
			testID={testID}
			style={{
				minWidth: Math.max(60, widths[column.index] ?? 0),
				maxWidth: 324,
				paddingHorizontal: paddingInline,
				paddingVertical: 8,
				borderColor: colors.stroke.light,
				borderRightWidth: borderRight,
				borderBottomWidth: row.last ? 0 : 1,
				backgroundColor: row.header ? colors.surface.neutral : undefined,
			}}
		>
			{/* Measures the content at its own width, so a column can shrink as well as grow with its cells */}
			<View
				style={{ alignSelf: contentAligns[align] }}
				onLayout={(event: LayoutChangeEvent) => {
					contentWidth.current = Math.ceil(event.nativeEvent.layout.width);
					report(id, column.index, contentWidth.current + 2 * paddingInline + borderRight);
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
		</View>
	);
};

export default MarkupTableCell;
