import Spinner from '../../helpers/Spinner.native';
import { Pressable, styled, Text, View } from '../../primitives';
import { iconCharacter } from '../../primitives/Icon/iconGlyph';
import type { PressEvents, LongPressEvents, ActionAccessibilityAttributes } from '../../types/Attributes.contract';
import type { ButtonContract } from './Button.contract';

export type ButtonProps = ButtonContract &
	PressEvents &
	LongPressEvents &
	ActionAccessibilityAttributes & {
		onClick?: () => void;
		testID?: string;
	};

const fontPaints = {
	'primary': { color: 'rcx-button-font-on-primary' },
	'primary-disabled': { color: 'rcx-button-font-on-primary-disabled' },
	'secondary': { color: 'rcx-button-font-on-secondary' },
	'secondary-disabled': { color: 'rcx-button-font-on-secondary-disabled' },
	'danger': { color: 'rcx-button-font-on-danger' },
	'danger-disabled': { color: 'rcx-button-font-on-danger-disabled' },
	'warning': { color: 'rcx-button-font-on-warning' },
	'warning-disabled': { color: 'rcx-button-font-on-warning-disabled' },
	'success': { color: 'rcx-button-font-on-success' },
	'success-disabled': { color: 'rcx-button-font-on-success-disabled' },
	'secondary-danger': { color: 'rcx-button-font-on-secondary-danger' },
	'secondary-danger-disabled': { color: 'rcx-button-font-on-secondary-danger-disabled' },
	'secondary-warning': { color: 'rcx-button-font-on-secondary-warning' },
	'secondary-warning-disabled': { color: 'rcx-button-font-on-secondary-warning-disabled' },
	'secondary-success': { color: 'rcx-button-font-on-secondary-success' },
	'secondary-success-disabled': { color: 'rcx-button-font-on-secondary-success-disabled' },
} as const;

const ButtonFrame = styled(View, {
	flexDirection: 'row',
	alignItems: 'center',
	justifyContent: 'center',
	gap: 4,
	borderWidth: 1,
	borderRadius: 'medium',
	variants: {
		paint: {
			'primary': { borderColor: 'rcx-button-background-primary-default', backgroundColor: 'rcx-button-background-primary-default' },
			'primary-disabled': {
				borderColor: 'rcx-button-background-primary-disabled',
				backgroundColor: 'rcx-button-background-primary-disabled',
			},
			'secondary': { borderColor: 'rcx-button-background-secondary-default', backgroundColor: 'rcx-button-background-secondary-default' },
			'secondary-disabled': {
				borderColor: 'rcx-button-background-secondary-disabled',
				backgroundColor: 'rcx-button-background-secondary-disabled',
			},
			'danger': { borderColor: 'rcx-button-background-danger-default', backgroundColor: 'rcx-button-background-danger-default' },
			'danger-disabled': { borderColor: 'rcx-button-background-danger-disabled', backgroundColor: 'rcx-button-background-danger-disabled' },
			'warning': { borderColor: 'rcx-button-background-warning-default', backgroundColor: 'rcx-button-background-warning-default' },
			'warning-disabled': {
				borderColor: 'rcx-button-background-warning-disabled',
				backgroundColor: 'rcx-button-background-warning-disabled',
			},
			'success': { borderColor: 'rcx-button-background-success-default', backgroundColor: 'rcx-button-background-success-default' },
			'success-disabled': {
				borderColor: 'rcx-button-background-success-disabled',
				backgroundColor: 'rcx-button-background-success-disabled',
			},
			'secondary-danger': {
				borderColor: 'rcx-button-background-secondary-danger-default',
				backgroundColor: 'rcx-button-background-secondary-danger-default',
			},
			'secondary-danger-disabled': {
				borderColor: 'rcx-button-background-secondary-danger-disabled',
				backgroundColor: 'rcx-button-background-secondary-danger-disabled',
			},
			'secondary-warning': {
				borderColor: 'rcx-button-background-secondary-warning-default',
				backgroundColor: 'rcx-button-background-secondary-warning-default',
			},
			'secondary-warning-disabled': {
				borderColor: 'rcx-button-background-secondary-warning-disabled',
				backgroundColor: 'rcx-button-background-secondary-warning-disabled',
			},
			'secondary-success': {
				borderColor: 'rcx-button-background-secondary-success-default',
				backgroundColor: 'rcx-button-background-secondary-success-default',
			},
			'secondary-success-disabled': {
				borderColor: 'rcx-button-background-secondary-success-disabled',
				backgroundColor: 'rcx-button-background-secondary-success-disabled',
			},
		},
		box: {
			'default': { minWidth: 80, height: 40, paddingHorizontal: 14 },
			'small': { minWidth: 56, height: 28, paddingHorizontal: 6 },
			'medium': { minWidth: 64, height: 32, paddingHorizontal: 10 },
			'large': { minWidth: 96, height: 48, paddingHorizontal: 22 },
			'square': { width: 40, height: 40 },
			'mini-square': { width: 20, height: 20 },
			'tiny-square': { width: 24, height: 24 },
			'small-square': { width: 28, height: 28 },
			'medium-square': { width: 32, height: 32 },
			'large-square': { width: 40, height: 40 },
		},
		// About four characters wide, so a label of one or two characters fits
		compact: { true: { minWidth: 32 } },
	},
});

const ButtonLabel = styled(Text, {
	fontSize: '0.875rem',
	lineHeight: '1.25rem',
	fontWeight: '500',
	textAlign: 'center',
	variants: { paint: fontPaints },
});

const ButtonGlyph = styled(Text, {
	fontFamily: 'RocketChat',
	lineHeight: 1,
	variants: {
		paint: fontPaints,
		size: { small: { fontSize: 12 }, regular: { fontSize: 16 } },
	},
});

const ButtonSpinner = styled(Text, { render: <Spinner />, variants: { paint: fontPaints } });

// Mini and tiny take the default box unless square
const boxOf = (size: ButtonProps['size'], square: boolean | undefined) => {
	if (square) {
		return size ? (`${size}-square` as const) : 'square';
	}
	return size === 'small' || size === 'medium' || size === 'large' ? size : 'default';
};

function Button({ variant = 'secondary', size, square, compact, disabled, loading, icon, children, onPress, ...press }: ButtonProps) {
	const unavailable = disabled || loading;
	const paint = unavailable ? (`${variant}-disabled` as const) : variant;

	return (
		<Pressable press={{ ...press, role: press.role ?? 'button', onPress: () => onPress?.(), disabled: unavailable }} frame>
			<ButtonFrame paint={paint} box={boxOf(size, square)} compact={compact && !square}>
				{loading && <ButtonSpinner paint={paint} />}
				{icon && !loading && (
					<ButtonGlyph aria-hidden paint={paint} size={size === 'small' ? 'small' : 'regular'}>
						{iconCharacter(icon)}
					</ButtonGlyph>
				)}
				{children != null && <ButtonLabel paint={paint}>{children}</ButtonLabel>}
			</ButtonFrame>
		</Pressable>
	);
}

export default Button;
export { Button };
