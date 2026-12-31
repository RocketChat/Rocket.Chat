import { Box, ButtonGroup } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ComposerActionsProps = {
	children: ReactNode;
};

/**
 * The actions a room shows where its composer would be, such as signing in to talk.
 */
const ComposerActions = ({ children }: ComposerActionsProps) => (
	<Box paddingBlock='x16'>
		<ButtonGroup>{children}</ButtonGroup>
	</Box>
);

export default ComposerActions;
