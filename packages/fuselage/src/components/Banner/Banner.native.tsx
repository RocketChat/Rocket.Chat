import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import statusTokens from '@rocket.chat/fuselage-tokens/dist/status.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import { Text, View, useColorScheme } from 'react-native';

import type { BannerContract } from './Banner.contract';

export type BannerProps = Pick<BannerContract, 'title' | 'children' | 'variant'>;

const Banner = ({ title, children, variant = 'neutral' }: BannerProps) => {
	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
	const scheme = useColorScheme();
	const theme = scheme === 'dark' ? 'dark' : 'light';
	const font = fontTokens[theme];
	const surface = surfaceTokens[theme];
	const stroke = strokeTokens[theme];
	const status = statusTokens[theme];

	const topBorderColors = {
		neutral: 'transparent',
		info: status['font-on-info'],
		success: status['font-on-success'],
		warning: status['font-on-warning'],
		danger: status['font-on-danger'],
	};

	return (
		<View
			style={{
				alignSelf: 'stretch',
				paddingVertical: 14,
				paddingHorizontal: 16,
				borderTopWidth: 4,
				borderTopColor: topBorderColors[variant],
				borderBottomWidth: 1,
				borderBottomColor: stroke.extraLight,
				backgroundColor: surface.tint,
			}}
		>
			{title ? <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '700', color: font.default }}>{title}</Text> : null}
			{children ? <Text style={{ fontSize: 14, lineHeight: 20, color: font.default, marginTop: title ? 4 : 0 }}>{children}</Text> : null}
		</View>
	);
};

export default Banner;
