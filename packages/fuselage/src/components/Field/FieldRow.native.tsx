import { styled, View } from '@tamagui/core';

export type FieldRowProps = {
	children?: import('react').ReactNode;
	justify?: 'end';
};

const FieldRowFrame = styled(View, {
	flexDirection: 'row',
	justifyContent: 'space-between',
	alignItems: 'center',
	flexShrink: 1,
	marginTop: '$x4',
	marginBottom: 2,

	variants: {
		justify: {
			end: { justifyContent: 'flex-end' },
			between: {},
		},
	} as const,
});

const FieldRow = ({ children, justify }: FieldRowProps) => (
	<FieldRowFrame justify={justify === 'end' ? 'end' : 'between'}>{children}</FieldRowFrame>
);

export default FieldRow;
