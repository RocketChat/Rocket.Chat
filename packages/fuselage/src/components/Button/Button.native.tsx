import { styled, Text, View } from '@tamagui/core';

import type { ButtonContract } from './Button.contract';
import { Icon } from '../Icon';
import { PressTarget } from '../PressTarget';
import type { PressEvents, LongPressEvents, ActionAccessibilityAttributes } from '../../types/Attributes.contract';

export type ButtonProps = ButtonContract &
	PressEvents &
	LongPressEvents &
	ActionAccessibilityAttributes & {
		onClick?: () => void;
		testID?: string;
	};

const buttonPaints = {
	'primary': {
		borderColor: '$rcx-button-background-primary-default',
		backgroundColor: '$rcx-button-background-primary-default',
	},
	'primary-disabled': {
		borderColor: '$rcx-button-background-primary-disabled',
		backgroundColor: '$rcx-button-background-primary-disabled',
	},
	'secondary': {
		borderColor: '$rcx-button-background-secondary-default',
		backgroundColor: '$rcx-button-background-secondary-default',
	},
	'secondary-disabled': {
		borderColor: '$rcx-button-background-secondary-disabled',
		backgroundColor: '$rcx-button-background-secondary-disabled',
	},
	'danger': {
		borderColor: '$rcx-button-background-danger-default',
		backgroundColor: '$rcx-button-background-danger-default',
	},
	'danger-disabled': {
		borderColor: '$rcx-button-background-danger-disabled',
		backgroundColor: '$rcx-button-background-danger-disabled',
	},
} as const;

const contentPaints = {
	'primary': { color: '$rcx-button-font-on-primary' },
	'primary-disabled': { color: '$rcx-button-font-on-primary-disabled' },
	'secondary': { color: '$rcx-button-font-on-secondary' },
	'secondary-disabled': { color: '$rcx-button-font-on-secondary-disabled' },
	'danger': { color: '$rcx-button-font-on-danger' },
	'danger-disabled': { color: '$rcx-button-font-on-danger-disabled' },
} as const;

const ButtonFrame = styled(View, {
	flexDirection: 'row',
	alignItems: 'center',
	justifyContent: 'center',
	minWidth: 80,
	height: 40,
	paddingHorizontal: 14,
	paddingVertical: 8,
	borderWidth: 1,
	borderRadius: '$radius.medium',
	gap: 4,
	variants: {
		paint: buttonPaints,
		square: {
			true: {
				width: 40,
				minWidth: 40,
				height: 40,
				paddingHorizontal: 0,
				paddingVertical: 0,
			},
		},
		small: {
			true: {
				minWidth: 56,
				height: 28,
				paddingHorizontal: 6,
				paddingVertical: 4,
			},
		},
	},
});

const ButtonLabel = styled(Text, {
	fontSize: 14,
	lineHeight: 20,
	fontWeight: '500',
	textAlign: 'center',
	variants: {
		paint: contentPaints,
	},
});

function Button({ variant, size, square, disabled, loading, icon, children, ...press }: ButtonProps) {
	const unavailable = disabled || loading;
	const paint = unavailable ? (`${variant ?? 'secondary'}-disabled` as keyof typeof buttonPaints) : (variant ?? 'secondary');
	const safePaint = paint in buttonPaints ? paint : 'secondary';

	return (
		<PressTarget press={{ ...press, disabled: unavailable }}>
			<ButtonFrame paint={safePaint as keyof typeof buttonPaints} square={square} small={size === 'small'}>
				{icon && <Icon size='x16' name={icon} />}
				{children != null && (
					<ButtonLabel paint={safePaint as keyof typeof contentPaints}>{children}</ButtonLabel>
				)}
			</ButtonFrame>
		</PressTarget>
	);
}

export default Button;
export { Button };
