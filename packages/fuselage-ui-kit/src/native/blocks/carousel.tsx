import { useContext } from 'react';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { Image, ScrollView, Text, View } from 'react-native';

import { isRemoteImage, ButtonElement } from './elements';
import type { BlockProps } from './layout';
import { UiKitContext } from '../context';

const cardWidth = 280;

const isCard = (value: unknown): value is UiKit.CardBlock =>
	typeof value === 'object' && value !== null && 'type' in value && value.type === 'card';

const safeImage = (image: UiKit.CardImage | undefined) =>
	image && typeof image.image_url === 'string' && UiKit.isSafeUrl(image.image_url) ? image : undefined;

function NativeCardView({ card }: { card: UiKit.CardBlock }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const surface = surfaceTokens[theme];
	const heroImage = safeImage(card.hero_image);
	const icon = safeImage(card.icon);
	const title = card.title && 'text' in card.title ? card.title.text : undefined;
	const subtitle = card.subtitle && 'text' in card.subtitle ? card.subtitle.text : undefined;
	const body = card.body && 'text' in card.body ? card.body.text : undefined;
	const subtext = card.subtext && 'text' in card.subtext ? card.subtext.text : undefined;
	const actions = Array.isArray(card.actions)
		? (card.actions as UiKit.ButtonElement[]).map((a) => ({ ...a, appId: a.appId ?? card.appId, blockId: a.blockId ?? card.blockId }))
		: [];

	return (
		<View
			style={{
				width: cardWidth,
				borderWidth: 1,
				borderColor: surface.tint,
				borderRadius: 8,
				overflow: 'hidden',
				backgroundColor: surface.light,
			}}
		>
			{heroImage && isRemoteImage(heroImage.image_url) && (
				<Image
					source={{ uri: heroImage.image_url }}
					accessibilityLabel={heroImage.alt_text}
					resizeMode='cover'
					style={{ width: cardWidth, height: 160 }}
				/>
			)}
			<View style={{ padding: 12, gap: 8 }}>
				{(icon || title || subtitle) && (
					<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
						{icon && isRemoteImage(icon.image_url) && (
							<Image
								source={{ uri: icon.image_url }}
								accessibilityLabel={icon.alt_text}
								style={{ width: 36, height: 36, borderRadius: 6 }}
							/>
						)}
						<View style={{ flex: 1, minWidth: 0 }}>
							{title ? (
								<Text style={{ fontSize: 14, fontWeight: '700', color: font.titlesLabels }} numberOfLines={2}>
									{title}
								</Text>
							) : null}
							{subtitle ? <Text style={{ fontSize: 12, color: font.hint }}>{subtitle}</Text> : null}
						</View>
					</View>
				)}
				{body ? <Text style={{ fontSize: 14, lineHeight: 20, color: font.default }}>{body}</Text> : null}
				{subtext ? <Text style={{ fontSize: 12, color: font.hint }}>{subtext}</Text> : null}
				{actions.length > 0 && (
					<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
						{actions.map((action, idx) => (
							<ButtonElement key={idx} block={action} />
						))}
					</View>
				)}
			</View>
		</View>
	);
}

// ponytail: horizontal ScrollView with snap. No nav buttons — swipe is native.
// Upgrade to FlatList if card count gets large.
// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function CarouselBlock({ block }: BlockProps<UiKit.CarouselBlock>) {
	const cards = (Array.isArray(block.elements) ? block.elements : []).filter(isCard);
	if (cards.length === 0) return null;

	return (
		<ScrollView
			horizontal
			showsHorizontalScrollIndicator={false}
			snapToInterval={cardWidth + 8}
			decelerationRate='fast'
			contentContainerStyle={{ gap: 8 }}
			accessibilityRole='adjustable'
			accessibilityLabel='Carousel'
		>
			{cards.map((card, index) => (
				<NativeCardView key={index} card={{ ...card, appId: card.appId ?? block.appId, blockId: card.blockId ?? block.blockId }} />
			))}
		</ScrollView>
	);
}
