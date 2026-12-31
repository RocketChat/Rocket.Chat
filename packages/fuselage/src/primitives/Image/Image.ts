import { styled, View } from '@tamagui/core';

import type { FrameablePrimitive } from '../Frame';

/** A picture, and what every image frame is made of. */
export const Image = styled(View, { render: 'img' }) as FrameablePrimitive<'image'>;
