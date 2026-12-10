import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import statusTokens from '@rocket.chat/fuselage-tokens/dist/status.json';
import borderTokens from '@rocket.chat/fuselage-tokens/dist/border.json';
import type { ReactNode } from 'react';
import { Text, View, useColorScheme } from 'react-native';

import type { CalloutContract } from './Callout.contract';
import { Icon } from '../Icon';

export type CalloutProps = CalloutContract;

const defaultIcons = {
	info: 'info-circled',
	success: 'checkmark-circled',
	warning: 'warning',
	danger: 'ban',
} as const;

const borderColors = (theme: 'light' | 'dark', type?: CalloutContract['type']) => {
	const status = statusTokens[theme];
	const font = fontTokens[theme];
	if (!type) return font.secondaryInfo;
	const map = {
		info: status['font-on-info'],
		success: status['font-on-success'],
		warning: status['font-on-warning'],
		danger: status['font-on-danger'],
	};
	return map[type];
};

function Callout({ type, title, children, icon }: CalloutProps) {
	const scheme = useColorScheme();
	const theme = scheme === 'dark' ? 'dark' : 'light';
	const font = fontTokens[theme];
	const surface = surfaceTokens[theme];
	const { radius } = borderTokens;
	const borderColor = borderColors(theme, type);
	const iconName = icon || (type && defaultIcons[type]) || 'info-circled';
	const iconColor = type ? `status-font-on-${type}` as const : undefined;

	return (
		<View
			style={{
				flexDirection: 'row',
				alignItems: 'flex-start',
				flexShrink: 1,
				padding: 12,
				borderWidth: 1,
				borderColor,
				borderRadius: radius.medium,
				backgroundColor: surface.light,
			}}
		>
			<Icon name={iconName} size='x20' color={iconColor} />
			<View style={{ flexGrow: 1, flexShrink: 1, marginLeft: 12, gap: 2 }}>
				{title != null && (
					<Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '700', color: font.titlesLabels }} numberOfLines={1}>
						{title as ReactNode}
					</Text>
				)}
				{children != null && (
					<Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '400', color: font.default }}>
						{children}
					</Text>
				)}
			</View>
		</View>
	);
}

export default Callout;
