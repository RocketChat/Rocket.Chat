import { Text as TamaguiText } from '@tamagui/core';

import type { FrameablePrimitive } from './Frame';

/** The text every frame that sets a font is made of. */
export const Text = TamaguiText as FrameablePrimitive<'text'>;
