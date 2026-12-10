import buttonTokens from '@rocket.chat/fuselage-tokens/dist/button.json';
import borderTokens from '@rocket.chat/fuselage-tokens/dist/border.json';
import { Pressable, Text, View, useColorScheme } from 'react-native';

import type { ButtonContract } from './Button.contract';
import { Icon } from '../Icon';
import type { PressEvents, LongPressEvents, ActionAccessibilityAttributes } from '../../types/Attributes.contract';
import { mapPressHandlers } from '../../helpers/mapPressHandlers';

export type ButtonProps = ButtonContract &
	PressEvents &
	LongPressEvents &
	ActionAccessibilityAttributes & {
		onClick?: () => void;
		testID?: string;
	};

type ThemeKey = 'light' | 'dark';
type Variant = 'primary' | 'secondary' | 'danger';

const paints = (theme: ThemeKey, variant: Variant, disabled: boolean) => {
	const b = buttonTokens[theme];
	const bg = disabled
		? b[`background${cap(variant)}Disabled` as keyof typeof b]
		: b[`background${cap(variant)}Default` as keyof typeof b];
	const font = disabled
		? b[`fontOn${cap(variant)}Disabled` as keyof typeof b]
		: b[`fontOn${cap(variant)}` as keyof typeof b];
	return { bg: bg as string, font: font as string };
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Button({ variant, size, square, disabled, loading, icon, children, ...press }: ButtonProps) {
	const scheme = useColorScheme();
	const theme: ThemeKey = scheme === 'dark' ? 'dark' : 'light';
	const unavailable = disabled || loading;
	const v: Variant = variant ?? 'secondary';
	const { bg, font } = paints(theme, v, !!unavailable);
	const { radius } = borderTokens;
	const small = size === 'small';

	return (
		<Pressable
			{...mapPressHandlers(press)}
			disabled={unavailable}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				justifyContent: 'center',
				minWidth: square ? 40 : small ? 56 : 80,
				height: small ? 28 : 40,
				...(square ? { width: 40 } : {}),
				paddingHorizontal: square ? 0 : small ? 6 : 14,
				paddingVertical: square ? 0 : small ? 4 : 8,
				borderWidth: 1,
				borderColor: bg,
				borderRadius: radius.medium,
				backgroundColor: bg,
				gap: 4,
			}}
		>
			{icon && <Icon size={small ? 'x12' : 'x16'} name={icon} color={v === 'secondary' ? 'default' : 'white'} />}
			{children != null && (
				<Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '500', textAlign: 'center', color: font }}>
					{children}
				</Text>
			)}
		</Pressable>
	);
}

export default Button;
export { Button };
