import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import type * as UiKit from '@rocket.chat/ui-kit';
import { useContext } from 'react';
import { Pressable, Text } from 'react-native';

import { UiKitContext } from '../context';

export function FileInputElement({ block }: { block: UiKit.FileInputElement }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const stroke = strokeTokens[theme];
	return (
		<Pressable
			style={{
				borderWidth: 1,
				borderColor: stroke.light,
				borderRadius: 4,
				borderStyle: 'dashed',
				paddingHorizontal: 16,
				paddingVertical: 12,
				alignItems: 'center',
			}}
			accessibilityRole='button'
		>
			<Text style={{ fontSize: 14, color: font.hint }}>📎 {block.placeholder?.text ?? 'Choose file'}</Text>
		</Pressable>
	);
}
