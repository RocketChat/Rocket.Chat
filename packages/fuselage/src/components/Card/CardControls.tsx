import type { MouseEventHandler, ReactNode } from 'react';

import { Box } from '../Box';

export type CardControlsProps = {
	children?: ReactNode;
	onClick?: MouseEventHandler;
};

const CardControls = ({ children, onClick }: CardControlsProps) => <Box rcx-card__controls onClick={onClick}>{children}</Box>;

export default CardControls;
