import { Text } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ModalParagraphProps = {
	id?: string;
	children: ReactNode;
};

/**
 * A paragraph of a modal's text, in the font scale every modal paragraph shares.
 */
const ModalParagraph = ({ id, children }: ModalParagraphProps) => (
	<Text is='p' id={id} fontScale='p2'>
		{children}
	</Text>
);

export default ModalParagraph;
