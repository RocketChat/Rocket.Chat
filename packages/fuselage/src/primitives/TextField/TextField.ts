import { styled, Text } from '@tamagui/core';

import type { Frame, Primitive } from '../Frame';
import type { TextFieldContract } from './TextField.contract';

/** The contract as the web renderer takes it. */
export type TextFieldProps = TextFieldContract & {
	/** The element the frame renders takes the DOM events, and is a `textarea` for a text of many lines. */
	onChange?: never;
};

/** A field the user types text in, and what the frame of every such field is made of. */
export const TextField = styled(Text, { render: 'input' }, { isInput: true }) as unknown as Frame<unknown, 'field'> & Primitive<'field'>;
