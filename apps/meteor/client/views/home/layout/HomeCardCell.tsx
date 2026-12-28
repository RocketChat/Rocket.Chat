import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type HomeCardCellProps = {
	className?: string;
	children: ReactNode;
};

/**
 * A cell of the home page's card group: the width its card starts from, before the group stretches it.
 */
const HomeCardCell = ({ className, children }: HomeCardCellProps) => (
	<Box className={className} display='grid' width='x340'>
		{children}
	</Box>
);

export default HomeCardCell;
