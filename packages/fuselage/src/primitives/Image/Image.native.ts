import { Image as NativeImage } from 'react-native';

import type { Frameable } from '../Frame';

/** The picture every image frame is made of, which takes `src` and `alt`. */
export const Image = NativeImage as Frameable<unknown, 'image'>;
