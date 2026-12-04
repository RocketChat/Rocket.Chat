import borderTokens from '@rocket.chat/fuselage-tokens/dist/border.json';
import buttonTokens from '@rocket.chat/fuselage-tokens/dist/button.json';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';

import type { ButtonContract } from './Button.contract';
import { Icon } from '../Icon';

const btn = buttonTokens.light;
const { radius } = borderTokens;

type Variant = NonNullable<ButtonContract['variant']>;

const paints: Partial<Record<Variant, { bg: string; fg: string; border: string }>> = {
	'primary': { bg: btn.backgroundPrimaryDefault, fg: btn.fontOnPrimary, border: btn.backgroundPrimaryDefault },
	'secondary': { bg: btn.backgroundSecondaryDefault, fg: btn.fontOnSecondary, border: btn.backgroundSecondaryDefault },
	'danger': { bg: btn.backgroundDangerDefault, fg: btn.fontOnDanger, border: btn.backgroundDangerDefault },
	'success': { bg: btn.backgroundSuccessDefault, fg: btn.fontOnSuccess, border: btn.backgroundSuccessDefault },
	'secondary-danger': {
		bg: btn.backgroundSecondaryDangerDefault,
		fg: btn.fontOnSecondaryDanger,
		border: btn.backgroundSecondaryDangerDefault,
	},
};
// ponytail: warning, secondary-warning, secondary-success tokens not in fuselage-tokens — fall through to secondary

const sizes = {
	small: { h: 28, px: 6, py: 4, fontSize: 12, lineHeight: 16, fontWeight: '700' as const },
	medium: { h: 32, px: 10, py: 6, fontSize: 12, lineHeight: 16, fontWeight: '700' as const },
	large: { h: 48, px: 22, py: 12, fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
} as const;

const defaultSize = { h: 40, px: 14, py: 8, fontSize: 14, lineHeight: 20, fontWeight: '500' as const };

export type ButtonProps = ButtonContract & {
	onClick?: () => void;
	className?: string;
};

function Button({
	variant = 'secondary',
	size,
	small,
	medium,
	large,
	disabled,
	loading,
	icon,
	children,
	onPress,
	onClick,
	className: _,
}: ButtonProps) {
	const unavailable = disabled || loading;
	const paint = paints[variant] ?? paints.secondary;
	let flagSize: 'small' | 'medium' | 'large' | undefined;
	if (small) flagSize = 'small';
	else if (medium) flagSize = 'medium';
	else if (large) flagSize = 'large';
	const resolved = size ?? flagSize;
	const sz = (resolved && sizes[resolved as keyof typeof sizes]) ?? defaultSize;

	const iconSize = resolved === 'small' ? 'x16' : 'x20';
	const hasChildren = children !== undefined && children !== null;

	const content: ReactNode =
		typeof children === 'string' || typeof children === 'number' ? (
			<Text style={{ color: paint.fg, fontSize: sz.fontSize, lineHeight: sz.lineHeight, fontWeight: sz.fontWeight, textAlign: 'center' }}>
				{children}
			</Text>
		) : (
			children
		);

	return (
		<Pressable
			accessibilityRole='button'
			disabled={unavailable}
			onPress={onPress ?? onClick}
			style={{
				height: sz.h,
				paddingHorizontal: sz.px,
				paddingVertical: sz.py,
				backgroundColor: paint.bg,
				borderColor: paint.border,
				borderWidth: 1,
				borderRadius: radius.medium,
				alignItems: 'center',
				justifyContent: 'center',
				flexDirection: 'row',
				gap: hasChildren && icon ? 4 : 0,
				flexShrink: 1,
				opacity: unavailable ? 0.5 : 1,
			}}
		>
			{loading && <ActivityIndicator size='small' color={paint.fg} style={{ marginRight: 4 }} />}
			{icon && typeof icon === 'string' && <Icon name={icon} size={iconSize} style={{ color: paint.fg }} />}
			{content}
		</Pressable>
	);
}

export default Button;
