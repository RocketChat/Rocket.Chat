import { createTamagui, createTokens } from '@tamagui/core';

import { media as conditions } from './tamagui.media.js';
import { media as breakpoints, themes, tokens, webTokens } from './tamagui.tokens.js';

/** The one set of tokens and themes the web and native clients share. */
export const tamaguiConfig = createTamagui({
	tokens: createTokens(process.env.TAMAGUI_TARGET === 'native' ? tokens : webTokens),
	themes,
	media: { ...breakpoints, ...conditions },
	settings: { addThemeClassName: false },
});

export default tamaguiConfig;
