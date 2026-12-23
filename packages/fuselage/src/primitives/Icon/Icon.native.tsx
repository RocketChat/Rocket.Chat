import type { CommonAttributes } from '../../types/Attributes.contract';
import { styled } from '../styled';
import { Text } from '../Text';
import type { IconColor, IconContract } from './Icon.contract';
import { iconCharacter } from './iconGlyph';

export type { IconColor, IconContract, IconSize } from './Icon.contract';

export type IconProps = CommonAttributes &
	IconContract & {
		onPress?: () => void;
	};

const IconFrame = styled(Text, {
	fontFamily: 'RocketChat',
	fontWeight: '400',
	fontStyle: 'normal',
	lineHeight: 1,
});

const sizeToPixels = (size: IconContract['size']): number | undefined => {
	if (size === undefined) return undefined;
	if (typeof size === 'number') return size;
	return parseInt(size.slice(1), 10);
};

type StatusColor = Extract<IconColor, `status-${string}`>;

const isStatusColor = (color: IconColor): color is StatusColor => color.startsWith('status-');

/** The theme key of a color. */
const colorToThemeKey = (color: IconColor) => (isStatusColor(color) ? (`rcx-${color}` as const) : (`rcx-font-${color}` as const));

function Icon({ name, size, color = 'default', testID }: IconProps) {
	return (
		<IconFrame testID={testID} aria-hidden fontSize={sizeToPixels(size) ?? 16} color={colorToThemeKey(color)}>
			{iconCharacter(name)}
		</IconFrame>
	);
}

export default Icon;
