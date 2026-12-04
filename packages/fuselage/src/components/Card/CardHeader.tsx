import type { ReactNode } from 'react';

import { Box } from '../Box';

export type CardHeaderProps = {
	children: ReactNode;
	id?: string;
};

const CardHeader = ({ children, id }: CardHeaderProps) => (
	<Box id={id} rcx-card__header>
		{children}
	</Box>
);

export default CardHeader;
