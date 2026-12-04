import type { ReactNode } from 'react';

import { Box } from '../Box';

export type CardColProps = {
	children: ReactNode;
	id?: string;
};

const CardCol = ({ children, id }: CardColProps) => (
	<Box id={id} rcx-card__col>
		{children}
	</Box>
);

export default CardCol;
