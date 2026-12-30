import { Box } from '@rocket.chat/fuselage';
import type { ComponentProps, ReactNode } from 'react';

export type FloatingBubbleRowProps = {
	className?: ComponentProps<typeof Box>['className'];
	children: ReactNode;
};

/**
 * Centers a bubble floating over the top of the message list, such as the unread messages or upload progress.
 */
const FloatingBubbleRow = ({ className, children }: FloatingBubbleRowProps) => (
	<Box className={className} position='relative' display='flex' justifyContent='center' zIndex={3} marginBlockStart='x8'>
		{children}
	</Box>
);

export default FloatingBubbleRow;
