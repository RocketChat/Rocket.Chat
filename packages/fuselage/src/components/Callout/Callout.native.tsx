import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import statusTokens from '@rocket.chat/fuselage-tokens/dist/status.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import { Text, View, useColorScheme } from 'react-native';

import type { CalloutContract } from './Callout.contract';
import { Icon } from '../Icon';

export type CalloutProps = Pick<CalloutContract, 'type' | 'title' | 'icon' | 'children'>;

const defaultIcons = {
	info: 'info-circled',
	success: 'checkmark-circled',
	warning: 'warning',
	danger: 'ban',
} as const;

const Callout = ({ type, title, icon, children }: CalloutProps) => {
	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
	const scheme = useColorScheme();
	const theme = scheme === 'dark' ? 'dark' : 'light';
	const font = fontTokens[theme];
	const surface = surfaceTokens[theme];
	const status = statusTokens[theme];

	const borderColors = {
		info: status['font-on-info'],
		success: status['font-on-success'],
		warning: status['font-on-warning'],
		danger: status['font-on-danger'],
	};

	return (
		<View
			style={{
				flexDirection: 'row',
				padding: 12,
				borderWidth: 1,
				borderStyle: 'solid',
				borderColor: type ? borderColors[type] : font.secondaryInfo,
				borderRadius: 4,
				backgroundColor: surface.light,
			}}
		>
			<Icon name={icon ?? (type ? defaultIcons[type] : 'info-circled')} size='x20' color={type ? `status-font-on-${type}` : undefined} />
			<View style={{ flex: 1, marginLeft: 12 }}>
				{title ? <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '700', color: font.default }}>{title}</Text> : null}
				{children ? <Text style={{ fontSize: 14, lineHeight: 20, color: font.default, marginTop: title ? 4 : 0 }}>{children}</Text> : null}
			</View>
		</View>
	);
};

export default Callout;
