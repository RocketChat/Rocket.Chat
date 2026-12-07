import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type FieldRowActionProps = {
	children: ReactNode;
};

/**
 * An action that follows the input in a field's row, set apart from it.
 */
const FieldRowAction = ({ children }: FieldRowActionProps) => <Box marginInlineStart='x8'>{children}</Box>;

export default FieldRowAction;
