import { Pressable, Text, View } from 'react-native';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import * as UiKit from '@rocket.chat/ui-kit';

const font = fontTokens.light;
const stroke = strokeTokens.light;

export function FileInputElement({ block }: { block: UiKit.FileInputElement }) {
	return (
		<Pressable
			style={{ borderWidth: 1, borderColor: stroke.light, borderRadius: 4, borderStyle: 'dashed', paddingHorizontal: 16, paddingVertical: 12, alignItems: 'center' }}
			accessibilityRole='button'
		>
			<Text style={{ fontSize: 14, color: font.hint }}>📎 {block.placeholder?.text ?? 'Choose file'}</Text>
		</Pressable>
	);
}
