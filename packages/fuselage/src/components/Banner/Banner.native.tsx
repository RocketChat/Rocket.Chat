import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import statusTokens from '@rocket.chat/fuselage-tokens/dist/status.json';
import { Pressable, Text, View, useColorScheme } from 'react-native';

import type { BannerContract, BannerVariant } from './Banner.contract';

export type { BannerVariant } from './Banner.contract';

export type BannerProps = BannerContract;

const variantBorderColors = (theme: 'light' | 'dark', variant: BannerVariant) => {
	const status = statusTokens[theme];
	const map: Record<BannerVariant, string> = {
		neutral: 'transparent',
		info: status['font-on-info'],
		success: status['font-on-success'],
		warning: status['font-on-warning'],
		danger: status['font-on-danger'],
	};
	return map[variant];
};

function Banner({ variant = 'neutral', title, children, closeable, onClose, onAction }: BannerProps) {
	const scheme = useColorScheme();
	const theme = scheme === 'dark' ? 'dark' : 'light';
	const font = fontTokens[theme];
	const stroke = strokeTokens[theme];
	const surface = surfaceTokens[theme];
	const topBorderColor = variantBorderColors(theme, variant);

	const content = (
		<View
			style={{
				flexDirection: 'row',
				alignItems: 'flex-start',
				justifyContent: 'space-between',
				flexWrap: 'nowrap',
				paddingVertical: 14,
				paddingHorizontal: 16,
				borderTopWidth: 4,
				borderTopColor: topBorderColor,
				borderBottomWidth: 1,
				borderBottomColor: stroke.extraLight,
				backgroundColor: surface.tint,
			}}
		>
			<View style={{ flexDirection: 'column', flexGrow: 1, flexShrink: 1, alignSelf: 'center', gap: 4 }}>
				{title && <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '700', color: font.titlesLabels }}>{title}</Text>}
				{children != null && (
					<Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '400', color: font.default }}>{children}</Text>
				)}
			</View>
			{closeable && (
				<Pressable onPress={onClose} style={{ padding: 8 }}>
					<Text style={{ fontSize: 16, color: font.hint }}>✕</Text>
				</Pressable>
			)}
		</View>
	);

	if (onAction) {
		return <Pressable onPress={onAction}>{content}</Pressable>;
	}

	return content;
}

export default Banner;
