import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import { Children, createContext, useCallback, useMemo, useState } from 'react';
import { View, useColorScheme } from 'react-native';

import { ScrollArea } from '../../primitives';
import type { MarkupTableContract } from './Markup.contract';

export type MarkupTableProps = MarkupTableContract & { id?: string; className?: string };

const colorsOf = (scheme: string | null | undefined) => {
	const key = scheme === 'dark' ? 'dark' : 'light';
	return { font: fontTokens[key], stroke: strokeTokens[key], surface: surfaceTokens[key] };
};

export type MarkupTableColors = ReturnType<typeof colorsOf>;

/** What the cells of a native table share: the colors, and the width of each column, which is its widest cell's. */
export const MarkupTableNativeContext = createContext<{
	colors: MarkupTableColors;
	widths: readonly number[];
	report: (cell: string, column: number, width: number | undefined) => void;
}>({ colors: colorsOf('light'), widths: [], report: () => undefined });

/** Tells the cells of a native table whether they are in its header row, and whether in its last row. */
export const MarkupTableRowPlaceContext = createContext({ header: false, last: false });

/** Tells a native cell which column it is in, and whether that column is the last. */
export const MarkupTableColumnContext = createContext({ index: 0, last: false });

/** A table of rendered Markdown, which scrolls sideways when wider than its container. */
const MarkupTable = ({ head, children, spacedBefore, spacedAfter, testID }: MarkupTableProps) => {
	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
	const scheme = useColorScheme();
	const colors = useMemo(() => colorsOf(scheme), [scheme]);
	const [cells, setCells] = useState<ReadonlyMap<string, { column: number; width: number }>>(() => new Map());

	// A column takes the width of its widest cell; React Native has no table layout to line the cells up
	const report = useCallback((cell: string, column: number, width: number | undefined) => {
		setCells((current) => {
			const known = current.get(cell);
			if (known?.column === column && known.width === width) return current;
			const next = new Map(current);
			if (width === undefined) next.delete(cell);
			else next.set(cell, { column, width });
			return next;
		});
	}, []);

	const widths = useMemo(() => {
		const next: number[] = [];
		for (const { column, width } of cells.values()) next[column] = Math.max(next[column] ?? 0, width);
		return next;
	}, [cells]);

	const shared = useMemo(() => ({ colors, widths, report }), [colors, widths, report]);
	const rows = Children.toArray(children);

	return (
		<View style={{ marginTop: spacedBefore ? 16 : 0, marginBottom: spacedAfter ? 16 : 0 }}>
			<ScrollArea direction='horizontal' testID={testID}>
				<View
					style={{
						alignSelf: 'flex-start',
						borderWidth: 1,
						borderColor: colors.stroke.light,
						borderRadius: 6,
						overflow: 'hidden',
					}}
				>
					<MarkupTableNativeContext.Provider value={shared}>
						<MarkupTableRowPlaceContext.Provider value={{ header: true, last: rows.length === 0 }}>
							{head}
						</MarkupTableRowPlaceContext.Provider>
						{rows.map((row, index) => (
							<MarkupTableRowPlaceContext.Provider key={index} value={{ header: false, last: index === rows.length - 1 }}>
								{row}
							</MarkupTableRowPlaceContext.Provider>
						))}
					</MarkupTableNativeContext.Provider>
				</View>
			</ScrollArea>
		</View>
	);
};

export default MarkupTable;
