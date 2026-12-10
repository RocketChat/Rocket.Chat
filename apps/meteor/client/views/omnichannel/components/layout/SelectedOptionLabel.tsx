import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type SelectedOptionLabelProps = {
	children: ReactNode;
};

/**
 * The selected option shown inside a select, filling the room its caret leaves.
 */
const SelectedOptionLabel = ({ children }: SelectedOptionLabelProps) => <Box flexGrow={1}>{children}</Box>;

export default SelectedOptionLabel;
