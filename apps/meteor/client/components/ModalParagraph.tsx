import { Text } from '@rocket.chat/fuselage';
import type { ComponentProps } from 'react';

export type ModalParagraphProps = Omit<ComponentProps<'p'>, 'color' | 'is'>;

/**
 * A paragraph of a modal's text, in the font scale every modal paragraph shares.
 */
const ModalParagraph = (props: ModalParagraphProps) => <Text is='p' fontScale='p2' {...props} />;

export default ModalParagraph;
