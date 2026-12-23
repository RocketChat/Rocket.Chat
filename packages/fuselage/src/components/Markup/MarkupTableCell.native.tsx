import { useContext, useEffect, useId, useRef } from 'react';

import { styled, Text, View } from '../../primitives';
import type { MarkupTableCellContract } from './Markup.contract';
import { MarkupTableColumnContext, MarkupTableNativeContext, MarkupTableRowPlaceContext } from './MarkupTable.native';

export type MarkupTableCellProps = MarkupTableCellContract & { id?: string; className?: string };

const paddingInline = 12;

const MarkupTableCellFrame = styled(View, {
	maxWidth: 324,
	paddingHorizontal: paddingInline,
	paddingVertical: 8,
	borderColor: 'rcx-stroke-light',
	variants: {
		look: { header: { backgroundColor: 'rcx-surface-neutral' }, body: {} },
	},
});

const MarkupTableCellContent = styled(View, {
	variants: {
		align: { start: { alignSelf: 'flex-start' }, center: { alignSelf: 'center' }, end: { alignSelf: 'flex-end' } },
	},
});

const MarkupTableCellText = styled(Text, {
	fontSize: '0.875rem',
	lineHeight: '1.25rem',
	variants: {
		look: {
			header: { fontWeight: '700', color: 'rcx-font-titles-labels' },
			body: { fontWeight: '400', color: 'rcx-font-default' },
		},
		align: { start: { textAlign: 'left' }, center: { textAlign: 'center' }, end: { textAlign: 'right' } },
	},
});

/** A cell of a table of rendered Markdown: a column header in the table's header row. */
const MarkupTableCell = ({ align = 'start', children, testID }: MarkupTableCellProps) => {
	const { widths, report } = useContext(MarkupTableNativeContext);
	const row = useContext(MarkupTableRowPlaceContext);
	const column = useContext(MarkupTableColumnContext);
	const id = useId();
	const borderRight = column.last ? 0 : 1;
	const look = row.header ? 'header' : 'body';

	const contentWidth = useRef<number | undefined>(undefined);

	// A cell that stops being last gains a right border without its content moving, so no layout event reports it
	useEffect(() => {
		if (contentWidth.current !== undefined) report(id, column.index, contentWidth.current + 2 * paddingInline + borderRight);
	}, [id, column.index, borderRight, report]);

	useEffect(() => () => report(id, column.index, undefined), [id, column.index, report]);

	return (
		<MarkupTableCellFrame
			testID={testID}
			look={look}
			minWidth={Math.max(60, widths[column.index] ?? 0)}
			borderRightWidth={borderRight}
			borderBottomWidth={row.last ? 0 : 1}
		>
			{/* Measures the content at its own width, so a column can shrink as well as grow with its cells */}
			<MarkupTableCellContent
				align={align}
				onLayout={(event) => {
					contentWidth.current = Math.ceil(event.nativeEvent.layout.width);
					report(id, column.index, contentWidth.current + 2 * paddingInline + borderRight);
				}}
			>
				<MarkupTableCellText look={look} align={align}>
					{children}
				</MarkupTableCellText>
			</MarkupTableCellContent>
		</MarkupTableCellFrame>
	);
};

export default MarkupTableCell;
