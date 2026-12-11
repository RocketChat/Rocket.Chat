import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import type * as UiKit from '@rocket.chat/ui-kit';
import { useContext } from 'react';
import { Pressable, Text, View } from 'react-native';

import { UiKitContext } from '../context';

export function VideoConferenceBlock({ block }: { block: UiKit.VideoConferenceBlock }) {
	const { theme, onAction } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const stroke = strokeTokens[theme];
	return (
		<View style={{ borderWidth: 1, borderColor: stroke.light, borderRadius: 4, padding: 12, gap: 8 }}>
			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
				<View
					style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: '#156ff5', alignItems: 'center', justifyContent: 'center' }}
				>
					<Text style={{ color: '#fff', fontSize: 14 }}>📹</Text>
				</View>
				<Text style={{ fontSize: 14, fontWeight: '600', color: font.default }}>Call ongoing</Text>
			</View>
			<Pressable
				style={{ backgroundColor: '#156ff5', borderRadius: 4, paddingVertical: 8, paddingHorizontal: 16, alignSelf: 'flex-start' }}
				accessibilityRole='button'
				onPress={() =>
					onAction({ appId: block.appId || 'videoconf-core', blockId: block.blockId || '', actionId: 'join', value: block.blockId || '' })
				}
			>
				<Text style={{ color: '#fff', fontWeight: '600', fontSize: 14 }}>Join</Text>
			</Pressable>
			<Text style={{ fontSize: 11, color: font.hint }}>Call ID: {block.callId} (requires server)</Text>
		</View>
	);
}
