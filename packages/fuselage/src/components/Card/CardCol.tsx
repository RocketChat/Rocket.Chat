import type { ReactNode } from 'react';

import { Box } from '../Box';

export type CardColProps = {
	children: ReactNode;
};

const CardCol = ({ children }: CardColProps) => (
	<Box rcx-card__col>
		{children}
	</Box>
);

export default CardCol;
