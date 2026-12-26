import { Text as TamaguiText } from '@tamagui/core';

import type { Frame, Primitive } from './Frame';

/** The text every frame that sets a font is made of. */
export const Text = TamaguiText as unknown as Frame<unknown, 'text'> & Primitive<'text'>;
