import type { MouseEventHandler, ReactNode } from 'react';

import { Box } from '../Box';

export type CardControlsProps = {
	children?: ReactNode;
	onClick?: MouseEventHandler;
	id?: string;
};

const CardControls = ({ children, onClick, id }: CardControlsProps) => (
	<Box id={id} rcx-card__controls onClick={onClick}>
		{children}
	</Box>
);

export default CardControls;
