import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import statusTokens from '@rocket.chat/fuselage-tokens/dist/status.json';
import nameToCharacterMapping from '@rocket.chat/icons';
import { Text } from 'react-native';

import type { IconContract } from './Icon.contract';
import type { CommonAttributes } from '../../types/Attributes.contract';

export type { IconColor, IconContract, IconSize } from './Icon.contract';

export type IconProps = CommonAttributes &
	IconContract & {
		onPress?: () => void;
	};

const font = fontTokens.light;
const status = statusTokens.light;

const colorMap: Record<string, string> = {
	'white': font.white,
	'disabled': font.disabled,
	'annotation': font.annotation,
	'hint': font.hint,
	'secondary-info': font.secondaryInfo,
	'default': font.default,
	'titles-labels': font.titlesLabels,
	'info': font.info,
	'danger': font.danger,
	'pure-black': font.pureBlack,
	'pure-white': font.pureWhite,
	'status-font-on-info': status['font-on-info'],
	'status-font-on-primary': status['font-on-primary'],
	'status-font-on-success': status['font-on-success'],
	'status-font-on-warning': status['font-on-warning'],
	'status-font-on-warning-2': status['font-on-warning-2'],
	'status-font-on-danger': status['font-on-danger'],
	'status-font-on-service-1': status['font-on-service-1'],
	'status-font-on-service-2': status['font-on-service-2'],
};

const sizeToPixels = (size: IconContract['size']): number | undefined => {
	if (size === undefined) return undefined;
	if (typeof size === 'number') return size;
	return parseInt(size.slice(1), 10);
};

function Icon({ name, size, color, testID }: IconProps) {
	const fontSize = sizeToPixels(size) ?? 16;
	const resolvedColor = color ? colorMap[color] : undefined;

	return (
		<Text
			testID={testID}
			aria-hidden
			style={{
				fontFamily: 'RocketChat',
				fontSize,
				lineHeight: fontSize,
				fontWeight: '400',
				fontStyle: 'normal',
				...(resolvedColor ? { color: resolvedColor } : {}),
			}}
		>
			{nameToCharacterMapping[name]}
		</Text>
	);
}

export default Icon;
