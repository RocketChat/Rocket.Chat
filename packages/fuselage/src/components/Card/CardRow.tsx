import type { ReactNode } from 'react';

import { Box } from '../Box';

export type CardRowProps = {
	children: ReactNode;
};

const CardRow = ({ children }: CardRowProps) => (
	<Box rcx-card__row>
		{children}
	</Box>
);

export default CardRow;
