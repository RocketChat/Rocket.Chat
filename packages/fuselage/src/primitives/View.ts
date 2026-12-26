import { View as TamaguiView } from '@tamagui/core';

import type { Frame, Primitive } from './Frame';

/** The box every layout frame is made of. */
export const View = TamaguiView as unknown as Frame & Primitive<'box'>;
