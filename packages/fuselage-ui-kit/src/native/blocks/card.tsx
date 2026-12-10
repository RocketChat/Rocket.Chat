import { Icon } from '@rocket.chat/fuselage';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import type * as UiKit from '@rocket.chat/ui-kit';
import { useContext } from 'react';
import { Image, Text, View } from 'react-native';

import { isRemoteImage } from './elements';
import type { NativeSurfaceRenderer } from '../UiKitMessage';
import { UiKitContext } from '../context';

export function CardBlock({ block, renderer }: { block: UiKit.CardBlock; renderer: NativeSurfaceRenderer }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const stroke = strokeTokens[theme];
	const surface = surfaceTokens[theme];
	const heroUrl = block.hero_image?.image_url;
	const iconUrl = block.icon?.image_url;

	return (
		<View style={{ borderWidth: 1, borderColor: stroke.extraLight, borderRadius: 8, backgroundColor: surface.tint, overflow: 'hidden' }}>
			{heroUrl && isRemoteImage(heroUrl) && (
				<Image
					source={{ uri: heroUrl }}
					style={{ width: '100%', height: 160 }}
					resizeMode='cover'
					accessibilityLabel={block.hero_image?.alt_text}
				/>
			)}
			<View style={{ padding: 12, gap: 6 }}>
				{(iconUrl || block.title) && (
					<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
						{iconUrl && isRemoteImage(iconUrl) && (
							<Image
								source={{ uri: iconUrl }}
								style={{ width: 24, height: 24, borderRadius: 4 }}
								accessibilityLabel={block.icon?.alt_text}
							/>
						)}
						{block.title && <Text style={{ fontSize: 16, fontWeight: '700', color: font.default, flex: 1 }}>{block.title.text}</Text>}
					</View>
				)}
				{block.subtitle && <Text style={{ fontSize: 13, color: font.hint }}>{block.subtitle.text}</Text>}
				{block.body && <Text style={{ fontSize: 14, color: font.default }}>{block.body.text}</Text>}
				{block.subtext && <Text style={{ fontSize: 12, color: font.hint }}>{block.subtext.text}</Text>}
				{block.actions && block.actions.length > 0 && (
					<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
						{block.actions.map((action, i) =>
							renderer.renderActionsBlockElement(
								{ ...action, appId: action.appId ?? block.appId, blockId: action.blockId ?? block.blockId },
								i,
							),
						)}
					</View>
				)}
			</View>
		</View>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function InfoCardBlock({ block, renderer }: { block: UiKit.InfoCardBlock; renderer: NativeSurfaceRenderer }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const stroke = strokeTokens[theme];
	const surface = surfaceTokens[theme];
	const bgVariant: Record<string, Record<string, string>> = {
		light: { default: surface.light, success: '#e8f5e9', danger: '#ffebee', warning: '#fff8e1' },
		dark: { default: surface.light, success: '#1b3a2a', danger: '#3d1519', warning: '#3d3517' },
	};
	const bg = bgVariant[theme]?.[block.background ?? 'default'] ?? surface.light;

	return (
		<View style={{ borderWidth: 1, borderColor: stroke.extraLight, borderRadius: 8, backgroundColor: bg, padding: 12, gap: 8 }}>
			{/* oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unavailable in web workspace */}
			{block.elements?.map((el, i) => {
				if ('type' in el && el.type === 'icon') {
					return (
						<View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
							<Icon name={(el as UiKit.IconElement).name as any} size='x20' />
							{'text' in el && typeof el.text === 'object' && <Text style={{ fontSize: 14, color: font.default }}>{el.text.text}</Text>}
						</View>
					);
				}
				if ('type' in el && (el.type === 'plain_text' || el.type === 'mrkdwn')) {
					return (
						<Text key={i} style={{ fontSize: 14, color: font.default }}>
							{(el as UiKit.TextObject).text}
						</Text>
					);
				}
				return null;
			})}
			{block.action && <View style={{ marginTop: 4 }}>{renderer.renderActionsBlockElement(block.action, 0)}</View>}
		</View>
	);
}
