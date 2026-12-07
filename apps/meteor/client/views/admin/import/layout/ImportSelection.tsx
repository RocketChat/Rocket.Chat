import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type ImportSelectionProps = {
	children: ReactNode;
};

/**
 * The import status, the tabs and the table of what to import; the table takes the remaining height.
 */
const ImportSelection = ({ children }: ImportSelectionProps) => (
	<Box display='flex' flexDirection='column' gap='x24' flexGrow={1} minHeight={0}>
		{children}
	</Box>
);

export default ImportSelection;
