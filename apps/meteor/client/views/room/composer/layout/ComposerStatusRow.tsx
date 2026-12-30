import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ComposerStatusRowProps = {
	children?: ReactNode;
};

/**
 * The row under the message box, with who is active in the room at the start and the composer's hint at the end.
 * Empty, it keeps its height while the composer loads, so the room doesn't move when it appears.
 */
const ComposerStatusRow = ({ children }: ComposerStatusRowProps) => (
	<Box display='flex' alignItems='center' justifyContent='space-between' minHeight='x20'>
		{children}
	</Box>
);

export default ComposerStatusRow;
