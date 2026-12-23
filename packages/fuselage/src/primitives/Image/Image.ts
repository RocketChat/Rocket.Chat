import { View } from '@tamagui/core';

import type { Frameable } from '../Frame';

/** The picture every image frame is made of, which takes `src` and `alt`. On the web the frame also declares `render: 'img'`. */
export const Image = View as Frameable<unknown, 'image'>;
