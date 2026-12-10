import { Box, CardGrid } from '@rocket.chat/fuselage';
import type { GridItemProps } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type ReportsGridProps = {
	breakpoints: GridItemProps;
	children: ReactNode;
};

/**
 * The report cards, centered and capped in width so they stay readable on very wide windows.
 */
const ReportsGrid = ({ breakpoints, children }: ReportsGridProps) => (
	<Box width='full' maxWidth='100rem' alignSelf='center'>
		<CardGrid breakpoints={breakpoints}>{children}</CardGrid>
	</Box>
);

export default ReportsGrid;
