import { View as TamaguiView } from '@tamagui/core';

import type { FrameablePrimitive } from './Frame';

/** The box every layout frame is made of. */
export const View = TamaguiView as FrameablePrimitive<'view'>;
