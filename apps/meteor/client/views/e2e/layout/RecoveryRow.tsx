import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type RecoveryRowProps = { id?: string; children: ReactNode; action: ReactNode };

/** A recovery status with its action, which wraps below the status when the space is narrow. */
const RecoveryRow = ({ id, children, action }: RecoveryRowProps) => (
	<Box display='flex' flexGrow={1} flexShrink={1} minWidth={0} alignItems='center' flexWrap='wrap' gap='x12'>
		<Box id={id} display='flex' flexDirection='column' flexBasis={208} flexGrow={1} minWidth={0}>
			{children}
		</Box>
		{action}
	</Box>
);

export default RecoveryRow;
