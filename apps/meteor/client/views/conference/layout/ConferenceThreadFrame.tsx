import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ConferenceThreadFrameProps = {
	children: ReactNode;
};

/**
 * Bounds a thread opened in the conference panel, so its drop target covers the thread and not the panel around it.
 */
const ConferenceThreadFrame = ({ children }: ConferenceThreadFrameProps) => (
	<Box position='relative' display='flex' flexDirection='column' width='full' height='full' overflow='hidden'>
		{children}
	</Box>
);

export default ConferenceThreadFrame;
