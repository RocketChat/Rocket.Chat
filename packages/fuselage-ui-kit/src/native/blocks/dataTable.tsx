import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import type * as UiKit from '@rocket.chat/ui-kit';
import { useContext } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { UiKitContext } from '../context';

// oxlint-disable-next-line typescript/no-unsafe-return -- react-native types unavailable in web workspace
const toList = <T,>(v: readonly T[] | undefined): readonly T[] => (Array.isArray(v) ? v : []);

const cellText = (cell: unknown): string => {
	if (!cell || typeof cell !== 'object') return '';
	if ('type' in cell && (cell as any).type === 'raw_text') return String((cell as any).text ?? '');
	if ('type' in cell && (cell as any).type === 'raw_number') return String((cell as any).value ?? '');
	if ('type' in cell && ((cell as any).type === 'plain_text' || (cell as any).type === 'mrkdwn')) return String((cell as any).text ?? '');
	return '';
};

export function DataTableBlock({ block }: { block: UiKit.DataTableBlock }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const stroke = strokeTokens[theme];
	const rows = toList(block.rows);
	const [header = [], ...bodyRows] = rows;
	const headerCells = toList(header);

	return (
		<View style={{ gap: 4 }}>
			{block.title && <Text style={{ fontSize: 14, fontWeight: '600', color: font.default }}>{block.title}</Text>}
			<ScrollView horizontal style={{ borderWidth: 1, borderColor: stroke.extraLight, borderRadius: 4 }}>
				<View>
					<View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: stroke.extraLight }}>
						{headerCells.map((cell, i) => (
							<View key={i} style={{ minWidth: 100, paddingHorizontal: 8, paddingVertical: 6 }}>
								<Text style={{ fontSize: 12, fontWeight: '700', color: font.default }} numberOfLines={1}>
									{cellText(cell)}
								</Text>
							</View>
						))}
					</View>
					{bodyRows.slice(0, 50).map((rowCells, ri) => (
						<View
							key={ri}
							style={{ flexDirection: 'row', borderBottomWidth: ri < bodyRows.length - 1 ? 1 : 0, borderBottomColor: stroke.extraLight }}
						>
							{toList(rowCells).map((cell, ci) => (
								<View key={ci} style={{ minWidth: 100, paddingHorizontal: 8, paddingVertical: 6 }}>
									<Text style={{ fontSize: 13, color: font.default }} numberOfLines={2}>
										{cellText(cell)}
									</Text>
								</View>
							))}
						</View>
					))}
					{bodyRows.length > 50 && (
						<View style={{ padding: 8 }}>
							<Text style={{ fontSize: 12, color: font.hint }}>Showing 50 of {bodyRows.length} rows</Text>
						</View>
					)}
				</View>
			</ScrollView>
		</View>
	);
}
