import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { useState, useContext } from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';

import { isRemoteImage } from './elements';
import type { BlockProps } from './layout';
import { UiKitContext } from '../context';

const maxImageHeight = 360;

export function ImageBlock({ block, renderer }: BlockProps<UiKit.ImageBlock>) {
	const { theme } = useContext(UiKitContext);
	const [size, setSize] = useState<{ width: number; height: number }>();
	const [failed, setFailed] = useState(false);
	if (!isRemoteImage(block.imageUrl)) return null;

	return (
		<View style={{ alignItems: 'flex-start', width: '100%' }}>
			{block.title ? (
				<View style={{ marginBottom: 4 }}>{renderer.renderTextObject(block.title, 0, UiKit.BlockContext.CONTEXT)}</View>
			) : null}
			{failed ? (
				<Text style={{ fontSize: 12, color: fontTokens[theme].hint }}>{block.altText}</Text>
			) : (
				<Image
					source={{ uri: block.imageUrl }}
					accessibilityLabel={block.altText}
					resizeMode='contain'
					onLoad={(e: { nativeEvent: { source: { width: number; height: number } } }) => {
						const { width, height } = e.nativeEvent.source;
						if (width > 0 && height > 0) setSize({ width, height });
					}}
					onError={() => setFailed(true)}
					style={{
						width: size?.width ?? '100%',
						maxWidth: '100%',
						aspectRatio: size ? size.width / size.height : 21 / 9,
						maxHeight: maxImageHeight,
						borderRadius: 4,
					}}
				/>
			)}
		</View>
	);
}


// ponytail: no iframe on native — thumbnail + open externally. Add expo-av inline player when needed.
// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function VideoBlock({ block, renderer }: BlockProps<UiKit.VideoBlock>) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const surface = surfaceTokens[theme];
	const [imgFailed, setImgFailed] = useState(false);
	const hasThumbnail = isRemoteImage(block.thumbnail_url);
	const safeVideoUrl = UiKit.isSafeUrl(block.video_url) ? block.video_url : undefined;
	const titleUrl = block.title_url && UiKit.isSafeUrl(block.title_url) ? block.title_url : undefined;

	const title =
		block.title && typeof block.title === 'object' && 'text' in block.title
			? renderer.renderTextObject(block.title, 0, UiKit.BlockContext.NONE)
			: null;

	const openVideo = () => {
		const url = safeVideoUrl ?? titleUrl;
		// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unavailable in web workspace
		if (url) Linking.openURL(url).catch(() => undefined);
	};

	return (
		<View style={{ width: '100%' }}>
			<Pressable
				accessibilityRole='button'
				accessibilityLabel={block.alt_text ?? 'Play video'}
				onPress={openVideo}
				disabled={!safeVideoUrl && !titleUrl}
				style={{
					width: '100%',
					aspectRatio: 16 / 9,
					borderRadius: 4,
					overflow: 'hidden',
					backgroundColor: surface.tint,
					alignItems: 'center',
					justifyContent: 'center',
				}}
			>
				{hasThumbnail && !imgFailed ? (
					<Image
						source={{ uri: block.thumbnail_url }}
						accessibilityLabel={block.alt_text}
						resizeMode='cover'
						onError={() => setImgFailed(true)}
						style={{ position: 'absolute', width: '100%', height: '100%' }}
					/>
				) : null}
				{safeVideoUrl ? (
					<View style={{ backgroundColor: surface.light, borderRadius: 24, padding: 12 }}>
						<Text style={{ fontSize: 20 }}>▶</Text>
					</View>
				) : null}
			</Pressable>
			{title ? (
				<Pressable
					// oxlint-disable-next-line typescript/no-unsafe-return, typescript/no-unsafe-call -- react-native types unavailable in web workspace
					onPress={titleUrl ? () => Linking.openURL(titleUrl).catch(() => undefined) : undefined}
					disabled={!titleUrl}
					style={{ marginTop: 8 }}
				>
					<Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '700', color: titleUrl ? font.info : font.default }}>
						{typeof block.title === 'object' && 'text' in block.title ? block.title.text : ''}
					</Text>
				</Pressable>
			) : null}
			{block.description && typeof block.description === 'object' && 'text' in block.description ? (
				<Text style={{ fontSize: 14, lineHeight: 20, color: font.hint, marginTop: 2 }}>{block.description.text}</Text>
			) : null}
			{block.provider_name || block.author_name ? (
				<Text style={{ fontSize: 12, lineHeight: 16, color: font.hint, marginTop: 4 }}>
					{[block.provider_name, block.author_name].filter(Boolean).join(' · ')}
				</Text>
			) : null}
		</View>
	);
}
