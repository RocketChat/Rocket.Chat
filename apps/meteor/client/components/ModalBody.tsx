import { Stack } from '@rocket.chat/fuselage';
import type { ComponentProps } from 'react';

export type ModalBodyProps = Omit<ComponentProps<'div'>, 'color' | 'is'>;

/**
 * The blocks of a modal's content, such as paragraphs, fields and a table, at one even spacing.
 */
const ModalBody = (props: ModalBodyProps) => <Stack gap='x24' {...props} />;

export default ModalBody;
