import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type PageDescriptionProps = {
	children: ReactNode;
};

/**
 * A short paragraph under a page's header that says what the page is for, aligned with the title.
 */
const PageDescription = ({ children }: PageDescriptionProps) => (
	<Box is='p' color='hint' fontScale='p2' marginInline='x24'>
		{children}
	</Box>
);

export default PageDescription;
