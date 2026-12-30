import { Icon as IconPrimitive } from '../../primitives';
import type { CommonAttributes } from '../../types/Attributes.contract';
import type { IconColor, IconContract } from './Icon.contract';

export type { IconColor, IconContract, IconSize } from './Icon.contract';

export type IconProps = CommonAttributes &
	IconContract & {
		onPress?: () => void;
	};

type StatusColor = Extract<IconColor, `status-${string}`>;

const isStatusColor = (color: IconColor): color is StatusColor => color.startsWith('status-');

/** The theme key of a color. */
const colorToThemeKey = (color: IconColor) => (isStatusColor(color) ? (`rcx-${color}` as const) : (`rcx-font-${color}` as const));

function Icon({ name, size, color = 'default', testID }: IconProps) {
	return <IconPrimitive testID={testID} name={name} size={typeof size === 'number' ? `x${size}` : size} color={colorToThemeKey(color)} />;
}

export default Icon;
