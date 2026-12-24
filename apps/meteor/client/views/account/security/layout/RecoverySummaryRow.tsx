import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type RecoverySummaryRowProps = { children: ReactNode; action: ReactNode };

const RecoverySummaryRow = ({ children, action }: RecoverySummaryRowProps) => (
	<Box display='flex' flexGrow={1} flexShrink={1} minWidth={0} alignItems='center' flexWrap='wrap' gap='x12'>
		<Box id='matrix-rotate' display='flex' flexDirection='column' flexBasis={208} flexGrow={1} minWidth={0}>
			{children}
		</Box>
		{action}
	</Box>
);

export default RecoverySummaryRow;
