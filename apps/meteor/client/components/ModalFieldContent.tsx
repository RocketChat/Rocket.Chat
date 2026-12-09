import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ModalFieldContentProps = {
	children: ReactNode;
};

/**
 * A field that is a modal's whole content, kept clear of the modal's footer so its focus ring shows whole.
 */
const ModalFieldContent = ({ children }: ModalFieldContentProps) => <Box paddingBlockEnd='x24'>{children}</Box>;

export default ModalFieldContent;
