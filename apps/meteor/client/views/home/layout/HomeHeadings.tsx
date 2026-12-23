import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type HomeHeadingsProps = {
	children: ReactNode;
};

/**
 * The space above, between and below the headings that introduce the home page's cards.
 */
const HomeHeadings = ({ children }: HomeHeadingsProps) => (
	<Box display='flex' flexDirection='column' rowGap='x32' paddingBlockStart='x20' paddingBlockEnd='x16'>
		{children}
	</Box>
);

export default HomeHeadings;
