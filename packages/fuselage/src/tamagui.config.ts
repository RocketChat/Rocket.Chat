import { createTamagui, createTokens } from '@tamagui/core';

import { animations } from './tamagui.animations';
import { media as conditions } from './tamagui.media';
import { media as breakpoints, themes, tokens, webTokens } from './tamagui.tokens';

/** The one set of tokens and themes the web and native clients share. */
export const tamaguiConfig = createTamagui({
	tokens: createTokens(process.env.TAMAGUI_TARGET === 'native' ? tokens : webTokens),
	themes,
	media: { ...breakpoints, ...conditions },
	settings: { addThemeClassName: false },
	...(animations ? { animations } : {}),
});

export default tamaguiConfig;
