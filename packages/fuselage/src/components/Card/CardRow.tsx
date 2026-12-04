import type { ReactNode } from 'react';

import { Box } from '../Box';

export type CardRowProps = {
	children: ReactNode;
	id?: string;
};

const CardRow = ({ children, id }: CardRowProps) => (
	<Box id={id} rcx-card__row>
		{children}
	</Box>
);

export default CardRow;
