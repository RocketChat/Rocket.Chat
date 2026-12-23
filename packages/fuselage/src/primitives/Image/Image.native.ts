import type { FrameablePrimitive } from '../Frame';
import { styledImage } from './styledImage.native';

/** A picture, and what every image frame is made of. */
export const Image: FrameablePrimitive<'image'> = styledImage({});
