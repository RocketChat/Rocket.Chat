import { styled, Text } from '@tamagui/core';

import type { FrameablePrimitive } from '../Frame';
import { iconSizes } from './Icon.contract';
import { iconCharacter, iconTable } from './iconGlyph';

/** An icon of the set, and what every frame that shows one is made of. */
export const Icon = styled(Text, {
	'aria-hidden': true,
	'fontFamily': 'RocketChat',
	'fontWeight': '400',
	'fontStyle': 'normal',
	'fontSize': 16,
	'lineHeight': 1,
	'color': 'rcx-font-default',
	'variants': {
		size: Object.fromEntries(iconSizes.map((pixels) => [`x${pixels}`, { fontSize: pixels }])),
		name: iconTable((name) => ({ children: iconCharacter(name) })),
	},
}) as FrameablePrimitive<'icon'>;
