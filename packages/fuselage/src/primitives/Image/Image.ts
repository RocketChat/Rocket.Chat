import { View } from '@tamagui/core';

import type { Primitive } from '../Frame';

/**
 * The picture every image frame is made of, which takes `src` and `alt`. On the web the frame also declares
 * `render: 'img'`, and the module that renders it declares it: the zero-runtime compiler cannot follow it to another.
 */
export const Image = View as unknown as Primitive<'image'>;
