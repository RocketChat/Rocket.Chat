import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type FloatingBubblesProps = {
	children: ReactNode;
};

/**
 * Lays the floating bubbles over the top of the message list, without taking space from it.
 */
const FloatingBubbles = ({ children }: FloatingBubblesProps) => (
	<Box position='absolute' width='full'>
		{children}
	</Box>
);

export default FloatingBubbles;
