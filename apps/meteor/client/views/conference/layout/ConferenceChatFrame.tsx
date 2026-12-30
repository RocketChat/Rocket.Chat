import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ConferenceChatFrameProps = {
	children: ReactNode;
};

/**
 * Stacks the conference chat's header over its room, filling the call window's side panel.
 */
const ConferenceChatFrame = ({ children }: ConferenceChatFrameProps) => (
	<Box position='relative' display='flex' flexDirection='column' flexGrow={1} height='full'>
		{children}
	</Box>
);

export default ConferenceChatFrame;
