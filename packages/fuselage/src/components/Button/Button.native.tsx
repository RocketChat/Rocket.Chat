import borderTokens from '@rocket.chat/fuselage-tokens/dist/border.json';
import buttonTokens from '@rocket.chat/fuselage-tokens/dist/button.json';
import { Pressable, Text, useColorScheme } from 'react-native';

import type { ButtonContract } from './Button.contract';
import { mapPressHandlers } from '../../helpers/mapPressHandlers';
import type { PressEvents, LongPressEvents, ActionAccessibilityAttributes } from '../../types/Attributes.contract';
import { Icon } from '../Icon';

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

const SQUARE_METRICS = { minWidth: 40, paddingHorizontal: 0, paddingVertical: 0 };
const SMALL_METRICS = { minWidth: 56, paddingHorizontal: 6, paddingVertical: 4 };
const DEFAULT_METRICS = { minWidth: 80, paddingHorizontal: 14, paddingVertical: 8 };

const metricsFor = (square: boolean | undefined, small: boolean) => {
	if (square) return SQUARE_METRICS;
	return small ? SMALL_METRICS : DEFAULT_METRICS;
};

function Button({ variant, size, square, disabled, loading, icon, children, ...press }: ButtonProps) {
	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
	const scheme = useColorScheme();
	const theme: ThemeKey = scheme === 'dark' ? 'dark' : 'light';
	const unavailable = disabled || loading;
	const v: Variant = variant ?? 'secondary';
	const { bg, font } = paints(theme, v, !!unavailable);
	const { radius } = borderTokens;
	const small = size === 'small';
	const { minWidth, paddingHorizontal, paddingVertical } = metricsFor(square, small);

	return (
		<Pressable
			{...mapPressHandlers(press)}
			disabled={unavailable}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				justifyContent: 'center',
				minWidth,
				height: small ? 28 : 40,
				...(square ? { width: 40 } : {}),
				paddingHorizontal,
				paddingVertical,
				borderWidth: 1,
				borderColor: bg,
				borderRadius: radius.medium,
				backgroundColor: bg,
				gap: 4,
			}}
		>
			{icon && <Icon size={small ? 'x12' : 'x16'} name={icon} color={v === 'secondary' ? 'default' : 'white'} />}
			{children != null && (
				<Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '500', textAlign: 'center', color: font }}>{children}</Text>
			)}
		</Pressable>
	);
}

export default Button;
export { Button };
