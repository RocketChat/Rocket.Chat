import { Text, View } from 'react-native';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import * as UiKit from '@rocket.chat/ui-kit';

import { renderNestedBlocks } from './layout';
import type { NativeSurfaceRenderer } from '../UiKitMessage';

const font = fontTokens.light;
const stroke = strokeTokens.light;

const widthFlex = { narrow: 1, standard: 2, wide: 3 } as const;

export function LayoutGridBlock({ block, renderer }: { block: UiKit.LayoutGridBlock; renderer: NativeSurfaceRenderer }) {
	const hasBorder = block.grid_lines === 'rows' || block.grid_lines === 'outer';
	const hasRowLines = block.grid_lines === 'rows';

	return (
		<View style={hasBorder ? { borderWidth: 1, borderColor: stroke.extraLight, borderRadius: 4, overflow: 'hidden' } : undefined}>
			{block.is_label_visible && block.label ? (
				<Text style={{ fontSize: 14, fontWeight: '700', color: font.default, padding: hasBorder ? 8 : 0, paddingBottom: 4 }}>{block.label}</Text>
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
								padding: 8,
								alignItems: item.horizontal_alignment === 'center' ? 'center' : item.horizontal_alignment === 'end' ? 'flex-end' : 'flex-start',
							}}
						>
							{renderNestedBlocks(renderer, [item.block])}
						</View>
					))}
				</View>
			))}
		</View>
	);
}
