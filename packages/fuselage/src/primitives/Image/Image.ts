import { styled, View } from '@tamagui/core';

import type { Frame, Primitive } from '../Frame';

/** A picture, and what every image frame is made of. */
export const Image = styled(View, { render: 'img' }) as unknown as Frame<unknown, 'image'> & Primitive<'image'>;
