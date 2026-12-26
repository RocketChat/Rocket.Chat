import type { Frame, Primitive } from '../Frame';
import { styledImage } from './styledImage.native';

/** A picture, and what every image frame is made of. */
export const Image = styledImage({}) as unknown as Frame<unknown, 'image'> & Primitive<'image'>;
