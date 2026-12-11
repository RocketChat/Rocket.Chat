import borderTokens from '@rocket.chat/fuselage-tokens/dist/border.json';
import buttonTokens from '@rocket.chat/fuselage-tokens/dist/button.json';
import nameToCharacterMapping from '@rocket.chat/icons';
import { ActivityIndicator, Pressable, Text, useColorScheme } from 'react-native';

import type { ButtonContract } from './Button.contract';
import { mapAccessibilityAttributes } from '../../helpers/mapAccessibilityAttributes';
import { mapPressHandlers } from '../../helpers/mapPressHandlers';
import type { PressEvents, LongPressEvents, ActionAccessibilityAttributes } from '../../types/Attributes.contract';

export type ButtonProps = ButtonContract &
	PressEvents &
	LongPressEvents &
	ActionAccessibilityAttributes & {
		onClick?: () => void;
		testID?: string;
	};

type ThemeKey = 'light' | 'dark';
type Variant = NonNullable<ButtonProps['variant']>;
type ButtonTokens = (typeof buttonTokens)['light'];

const paintTokens: Record<
	Variant,
	{ bg: keyof ButtonTokens; bgDisabled: keyof ButtonTokens; font: keyof ButtonTokens; fontDisabled: keyof ButtonTokens }
> = {
	'primary': {
		bg: 'backgroundPrimaryDefault',
		bgDisabled: 'backgroundPrimaryDisabled',
		font: 'fontOnPrimary',
		fontDisabled: 'fontOnPrimaryDisabled',
	},
	'secondary': {
		bg: 'backgroundSecondaryDefault',
		bgDisabled: 'backgroundSecondaryDisabled',
		font: 'fontOnSecondary',
		fontDisabled: 'fontOnSecondaryDisabled',
	},
	'danger': {
		bg: 'backgroundDangerDefault',
		bgDisabled: 'backgroundDangerDisabled',
		font: 'fontOnDanger',
		fontDisabled: 'fontOnDangerDisabled',
	},
	'warning': {
		bg: 'backgroundWarningDefault',
		bgDisabled: 'backgroundWarningDisabled',
		font: 'fontOnWarning',
		fontDisabled: 'fontOnWarningDisabled',
	},
	'success': {
		bg: 'backgroundSuccessDefault',
		bgDisabled: 'backgroundSuccessDisabled',
		font: 'fontOnSuccess',
		fontDisabled: 'fontOnSuccessDisabled',
	},
	'secondary-danger': {
		bg: 'backgroundSecondaryDangerDefault',
		bgDisabled: 'backgroundSecondaryDangerDisabled',
		font: 'fontOnSecondaryDanger',
		fontDisabled: 'onSecondaryDangerDisabled',
	},
	'secondary-warning': {
		bg: 'backgroundSecondaryWarningDefault',
		bgDisabled: 'backgroundSecondaryWarningDisabled',
		font: 'fontOnSecondaryWarning',
		fontDisabled: 'fontOnSecondaryWarningDisabled',
	},
	'secondary-success': {
		bg: 'backgroundSecondarySuccessDefault',
		bgDisabled: 'backgroundSecondarySuccessDisabled',
		font: 'fontOnSecondarySuccess',
		fontDisabled: 'fontOnSecondarySuccessDisabled',
	},
};

const paints = (theme: ThemeKey, variant: Variant, disabled: boolean) => {
	const tokens = buttonTokens[theme];
	const names = paintTokens[variant];
	return { bg: tokens[disabled ? names.bgDisabled : names.bg], font: tokens[disabled ? names.fontDisabled : names.font] };
};

type Box = { width?: number; minWidth: number; height: number; paddingHorizontal: number; paddingVertical: number };

const rectangles: Record<'default' | 'small' | 'medium' | 'large', Box> = {
	default: { minWidth: 80, height: 40, paddingHorizontal: 14, paddingVertical: 8 },
	small: { minWidth: 56, height: 28, paddingHorizontal: 6, paddingVertical: 4 },
	medium: { minWidth: 64, height: 32, paddingHorizontal: 10, paddingVertical: 6 },
	large: { minWidth: 96, height: 48, paddingHorizontal: 22, paddingVertical: 12 },
};

const squareSides: Record<NonNullable<ButtonProps['size']>, number> = { mini: 20, tiny: 24, small: 28, medium: 32, large: 40 };

// About four characters wide, so a label of one or two characters fits
const COMPACT_MIN_WIDTH = 32;

// Mini and tiny take the default box unless square, and compact only matters to a rectangular one
const boxFor = (size: ButtonProps['size'], square: boolean | undefined, compact: boolean | undefined): Box => {
	if (square) {
		const side = size ? squareSides[size] : 40;
		return { width: side, minWidth: side, height: side, paddingHorizontal: 0, paddingVertical: 0 };
	}
	const box = size === 'small' || size === 'medium' || size === 'large' ? rectangles[size] : rectangles.default;
	return compact ? { ...box, minWidth: COMPACT_MIN_WIDTH } : box;
};

function Button({ variant, size, square, compact, disabled, loading, icon, children, ...press }: ButtonProps) {
	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
	const scheme = useColorScheme();
	const theme: ThemeKey = scheme === 'dark' ? 'dark' : 'light';
	const unavailable = disabled || loading;
	const v: Variant = variant ?? 'secondary';
	const { bg, font } = paints(theme, v, !!unavailable);
	const { radius } = borderTokens;
	const iconSize = size === 'small' ? 12 : 16;
	const box = boxFor(size, square, compact);

	return (
		<Pressable
			accessibilityRole='button'
			{...mapAccessibilityAttributes({ ...press, disabled: unavailable })}
			{...mapPressHandlers(press)}
			disabled={unavailable}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				justifyContent: 'center',
				...box,
				borderWidth: 1,
				borderColor: bg,
				borderRadius: radius.medium,
				backgroundColor: bg,
				gap: 4,
			}}
		>
			{loading && <ActivityIndicator size='small' color={font} />}
			{icon && !loading && (
				<Text aria-hidden style={{ fontFamily: 'RocketChat', fontSize: iconSize, lineHeight: iconSize, color: font }}>
					{nameToCharacterMapping[icon]}
				</Text>
			)}
			{children != null && (
				<Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '500', textAlign: 'center', color: font }}>{children}</Text>
			)}
		</Pressable>
	);
}

export default Button;
export { Button };
