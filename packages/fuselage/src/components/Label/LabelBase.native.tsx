import { styled, Text } from '@tamagui/core';
import type { ReactNode } from 'react';

export type LabelBaseProps = {
	children?: ReactNode;
	disabled?: boolean;
	required?: boolean;
	field?: boolean;
};

const LabelFrame = styled(Text, {
	fontSize: 14,
	lineHeight: 20,
	fontWeight: '500',
	color: '$rcx-font-default',
	alignSelf: 'flex-start',

	variants: {
		look: {
			enabled: {},
			disabled: { color: '$rcx-font-secondary-info' },
		},
	} as const,
});

const RequiredMark = styled(Text, {
	color: '$rcx-font-danger',
	marginLeft: 4,
});

function LabelBase({ children, disabled, required }: LabelBaseProps) {
	return (
		<LabelFrame look={disabled ? 'disabled' : 'enabled'}>
			{children}
			{required ? <RequiredMark>*</RequiredMark> : null}
		</LabelFrame>
	);
}

export default LabelBase;
