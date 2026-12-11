import { styled, Text } from '@tamagui/core';
import type { ReactNode } from 'react';

export type FieldHintProps = {
	children?: ReactNode;
};

const FieldHintFrame = styled(Text, {
	marginVertical: 2,
	color: '$rcx-font-secondary-info',
	fontSize: 12,
	lineHeight: 16,
	fontWeight: '400',
});

const FieldHint = ({ children }: FieldHintProps) => <FieldHintFrame>{children}</FieldHintFrame>;

export default FieldHint;
