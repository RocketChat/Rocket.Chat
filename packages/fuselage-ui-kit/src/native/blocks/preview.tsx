import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { useContext } from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';

import { isRemoteImage } from './elements';
import type { BlockProps } from './layout';
import { UiKitContext } from '../context';

export function PreviewBlock({ block }: BlockProps<UiKit.PreviewBlock>) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const stroke = strokeTokens[theme];
	const surface = surfaceTokens[theme];
	const hasPreview = 'preview' in block && block.preview?.url;
	const hasThumb = 'thumb' in block && (block as any).thumb?.url;
	const thumbUrl = hasThumb ? (block as any).thumb.url : undefined;
	const previewUrl = hasPreview ? block.preview?.url : undefined;
	const externalUrl = 'externalUrl' in block ? (block as any).externalUrl : undefined;

	const titles = Array.isArray(block.title) ? block.title.map((t: UiKit.TextObject) => t.text).join(' ') : undefined;
	const descriptions = Array.isArray(block.description) ? block.description.map((d: UiKit.TextObject) => d.text).join(' ') : undefined;

	const content = (
		<View style={{ borderWidth: 1, borderColor: stroke.extraLight, borderRadius: 8, backgroundColor: surface.tint, overflow: 'hidden' }}>
			{previewUrl && isRemoteImage(previewUrl) && (
				<Image source={{ uri: previewUrl }} style={{ width: '100%', aspectRatio: 1.91, maxHeight: 200 }} resizeMode='cover' />
			)}
			<View style={{ flexDirection: 'row', padding: 12, gap: 12 }}>
				{thumbUrl && isRemoteImage(thumbUrl) && <Image source={{ uri: thumbUrl }} style={{ width: 48, height: 48, borderRadius: 4 }} />}
				<View style={{ flex: 1, gap: 2 }}>
					{titles && <Text style={{ fontSize: 14, fontWeight: '600', color: externalUrl ? font.info : font.default }}>{titles}</Text>}
					{descriptions && (
						<Text style={{ fontSize: 13, color: font.hint }} numberOfLines={3}>
							{descriptions}
						</Text>
					)}
				</View>
			</View>
		</View>
	);

	if (externalUrl && UiKit.isSafeUrl(externalUrl)) {
		return (
			// oxlint-disable-next-line typescript/no-unsafe-return, typescript/no-unsafe-call -- react-native types unavailable in web workspace
			<Pressable onPress={() => Linking.openURL(externalUrl).catch(() => undefined)} accessibilityRole='link'>
				{content}
			</Pressable>
		);
	}

	return content;
}
