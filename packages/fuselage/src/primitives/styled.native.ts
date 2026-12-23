import { styled as tamaguiStyled } from '@tamagui/core';

import { Image } from './Image/Image.native';
import { styledImage } from './Image/styledImage.native';
import type { Styled } from './styled';

const declare = tamaguiStyled as unknown as Styled;

/** Declares a frame: a `View`, a `Text` or an `Image` with its own look and variants. */
export const styled = ((base: unknown, options: object) =>
	base === Image ? styledImage(options) : declare(base as never, options)) as unknown as Styled;
