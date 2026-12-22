import { Text as TamaguiText } from '@tamagui/core';

import type { FrameablePrimitive } from './Frame';

/** The text every frame that sets a font is made of: on native, text does not inherit the font of a box around it. */
export const Text = TamaguiText as FrameablePrimitive<'text'>;
