import { Stack } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type MatrixAccessLayoutProps = { children: ReactNode };

const MatrixAccessLayout = ({ children }: MatrixAccessLayoutProps) => (
	<Stack grow align='center' justify='center' gap='x12'>
		{children}
	</Stack>
);

export default MatrixAccessLayout;
