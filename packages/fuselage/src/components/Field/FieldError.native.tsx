import { styled, Text } from '@tamagui/core';
import type { ReactNode } from 'react';

export type FieldErrorProps = {
	children?: ReactNode;
};

const FieldErrorFrame = styled(Text, {
	marginVertical: 2,
	color: '$rcx-font-danger',
	fontSize: 12,
	lineHeight: 16,
	fontWeight: '400',
});

const FieldError = ({ children }: FieldErrorProps) => <FieldErrorFrame>{children}</FieldErrorFrame>;

export default FieldError;
