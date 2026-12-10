import { useContext } from 'react';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import type * as UiKit from '@rocket.chat/ui-kit';
import { ScrollView, Text, View } from 'react-native';

import type { BlockProps } from './layout';
import { UiKitContext } from '../context';


const isRawTextCell = (cell: unknown): cell is { type: 'raw_text'; text: string } =>
	typeof cell === 'object' &&
	cell !== null &&
	'type' in cell &&
	(cell as any).type === 'raw_text' &&
	typeof (cell as any).text === 'string';

const isTextObject = (cell: unknown): cell is UiKit.TextObject =>
	typeof cell === 'object' &&
	cell !== null &&
	'type' in cell &&
	((cell as any).type === 'plain_text' || (cell as any).type === 'mrkdwn') &&
	typeof (cell as any).text === 'string';

// oxlint-disable-next-line typescript/no-unsafe-return -- react-native types unavailable in web workspace
const toList = <T,>(value: readonly T[] | undefined): readonly T[] => (Array.isArray(value) ? value : []);

const cellText = (cell: unknown): string => {
	if (isRawTextCell(cell)) return cell.text;
	if (isTextObject(cell)) return cell.text;
	return '';
};

export function TableBlock({ block }: BlockProps<UiKit.TableBlock>) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const stroke = strokeTokens[theme];
	const [header = [], ...rows] = toList(block.rows);

	return (
		<ScrollView horizontal style={{ borderWidth: 1, borderColor: stroke.extraLight, borderRadius: 4 }}>
			<View>
				<View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: stroke.extraLight }}>
					{toList(header).map((cell, i) => (
						<View key={i} style={{ minWidth: 100, paddingHorizontal: 8, paddingVertical: 6 }}>
							<Text style={{ fontSize: 12, fontWeight: '700', color: font.default }} numberOfLines={1}>
								{cellText(cell)}
							</Text>
						</View>
					))}
				</View>
				{rows.map((cells, ri) => (
					<View
						key={ri}
						style={{ flexDirection: 'row', borderBottomWidth: ri < rows.length - 1 ? 1 : 0, borderBottomColor: stroke.extraLight }}
					>
						{toList(cells).map((cell, ci) => (
							<View key={ci} style={{ minWidth: 100, paddingHorizontal: 8, paddingVertical: 6 }}>
								<Text style={{ fontSize: 13, color: font.default }} numberOfLines={2}>
									{cellText(cell)}
								</Text>
							</View>
						))}
					</View>
				))}
			</View>
		</ScrollView>
	);
}
