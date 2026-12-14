import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { useContext } from 'react';
import { Image, Text, View } from 'react-native';

import { isRemoteImage } from './elements';
import type { NativeSurfaceRenderer } from '../UiKitMessage';
import { UiKitContext } from '../context';
import { renderTextObject } from '../text';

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

	return (
		<View style={{ borderWidth: 1, borderColor: stroke.extraLight, borderRadius: 8, backgroundColor: surface.tint, overflow: 'hidden' }}>
			{block.rows.map((row, rowIndex) => (
				<View
					key={rowIndex}
					style={{
						padding: 16,
						backgroundColor: row.background === 'default' ? surface.light : undefined,
						flexDirection: 'row',
						alignItems: 'center',
						justifyContent: 'space-between',
						gap: 8,
					}}
				>
					<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
						{row.elements.map((element, index) => {
							if (element.type === 'icon') {
								return renderer.icon(element, UiKit.BlockContext.NONE, index);
							}
							return (
								<Text key={index} style={{ fontSize: 14, color: font.default }}>
									{renderTextObject(element, UiKit.BlockContext.NONE, index)}
								</Text>
							);
						})}
					</View>
					{row.action && renderer.renderActionsBlockElement(row.action, rowIndex)}
				</View>
			))}
		</View>
	);
}
