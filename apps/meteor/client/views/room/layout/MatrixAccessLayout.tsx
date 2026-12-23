import { Stack } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type MatrixAccessLayoutProps = { children: ReactNode; dialog?: ReactNode };

const MatrixAccessLayout = ({ children, dialog }: MatrixAccessLayoutProps) => (
	<Stack grow align='center' justify='center' gap='x12'>
		<div inert={Boolean(dialog)} aria-hidden={Boolean(dialog)}>
			{children}
		</div>
		{dialog}
	</Stack>
);

export default MatrixAccessLayout;
