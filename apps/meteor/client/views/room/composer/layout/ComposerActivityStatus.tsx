import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ComposerActivityStatusProps = {
	children: ReactNode;
};

/**
 * The line under the message box that announces who is typing, recording or uploading.
 */
const ComposerActivityStatus = ({ children }: ComposerActivityStatusProps) => (
	<Box role='status' height='x20' display='flex' alignItems='center'>
		{children}
	</Box>
);

export default ComposerActivityStatus;
