import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { useContext } from 'react';
import { Text, View } from 'react-native';

import { renderNestedBlocks } from '../../utils/renderNestedBlocks';
import type { NativeSurfaceRenderer } from '../UiKitMessage';
import { UiKitContext } from '../context';

const widthFlex = { narrow: 1, standard: 2, wide: 3 } as const;
// Narrow screens wrap items instead of shrinking them below these widths
const minWidths = { narrow: 64, standard: 96, wide: 128 } as const;

const alignItemsFor = (alignment: string | undefined) => {
	if (alignment === 'center') return 'center';
	if (alignment === 'end') return 'flex-end';
	if (alignment === 'start') return 'flex-start';
	return 'stretch';
};

export function LayoutGridBlock({ block, renderer }: { block: UiKit.LayoutGridBlock; renderer: NativeSurfaceRenderer }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const stroke = strokeTokens[theme];
	const hasBorder = block.grid_lines === 'rows' || block.grid_lines === 'outer';
	const hasRowLines = block.grid_lines === 'rows';

	return (
		<View style={hasBorder ? { borderWidth: 1, borderColor: stroke.extraLight, borderRadius: 4, overflow: 'hidden' } : undefined}>
			{block.is_label_visible && block.label ? (
				<Text style={{ fontSize: 14, fontWeight: '700', color: font.default, padding: hasBorder ? 8 : 0, paddingBottom: 4 }}>
					{block.label}
				</Text>
			) : null}
			{block.rows.map((row, ri) => (
				<View
					key={ri}
					style={{
						flexDirection: 'row',
						flexWrap: 'wrap',
						...(hasRowLines && ri > 0 ? { borderTopWidth: 1, borderTopColor: stroke.extraLight } : {}),
					}}
				>
					{row.items.map((item, ci) => (
						<View
							key={ci}
							style={{
								flex: widthFlex[item.width ?? 'standard'],
								minWidth: minWidths[item.width ?? 'standard'],
								padding: 8,
								alignItems: alignItemsFor(item.horizontal_alignment),
							}}
						>
							{renderNestedBlocks(renderer, [item.block], UiKit.layoutItemBlockTypes, block)}
						</View>
					))}
				</View>
			))}
		</View>
	);
}
