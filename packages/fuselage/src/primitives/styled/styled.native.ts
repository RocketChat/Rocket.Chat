import { styled as tamaguiStyled } from '@tamagui/core';

import { Image } from '../Image/Image.native';
import { isImageFrame, styledImage } from '../Image/styledImage.native';
import type { Styled } from './styled.contract';

const declare = tamaguiStyled as (base: object, options: object) => unknown;

/** Declares a frame: a frameable primitive, or another frame, with a look and variants of its own. */
export const styled = ((base: object, options: object) =>
	base === Image || isImageFrame(base) ? styledImage(options, base) : declare(base, options)) as Styled;
