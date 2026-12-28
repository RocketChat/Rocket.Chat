import { Stack } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ModalBodyProps = {
	children: ReactNode;
};

/**
 * The blocks of a modal's content, such as paragraphs, fields and a table, at one even spacing.
 */
const ModalBody = ({ children }: ModalBodyProps) => <Stack gap='x24'>{children}</Stack>;

export default ModalBody;
