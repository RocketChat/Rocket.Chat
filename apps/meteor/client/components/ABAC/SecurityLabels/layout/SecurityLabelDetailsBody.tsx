import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type SecurityLabelDetailsBodyProps = {
	children: ReactNode;
};

/**
 * Leaves room under a label's fields, since the details have no footer to close the dialog.
 */
const SecurityLabelDetailsBody = ({ children }: SecurityLabelDetailsBodyProps) => <Box paddingBlockEnd='x24'>{children}</Box>;

export default SecurityLabelDetailsBody;
