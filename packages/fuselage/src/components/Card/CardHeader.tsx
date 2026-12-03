import type { ReactNode } from 'react';

import { Box } from '../Box';

export type CardHeaderProps = {
	children: ReactNode;
};

const CardHeader = ({ children }: CardHeaderProps) => (
	<Box rcx-card__header>
		{children}
	</Box>
);

export default CardHeader;
