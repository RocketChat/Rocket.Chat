import { createTamagui, createTokens } from '@tamagui/core';

import { media as conditions } from './tamagui.media';
import { media as breakpoints, themes, tokens, webTokens } from './tamagui.tokens';

/** The one set of tokens and themes the web and native clients share. */
export const tamaguiConfig = createTamagui({
	tokens: createTokens(process.env.TAMAGUI_TARGET === 'native' ? tokens : webTokens),
	themes,
	media: { ...breakpoints, ...conditions },
	settings: { addThemeClassName: false, allowedStyleValues: 'strict-web' },
});

type FuselageTamaguiConfig = typeof tamaguiConfig;

declare module '@tamagui/core' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type -- module augmentation registers the config type by extending it, with no members of its own
	interface TamaguiCustomConfig extends FuselageTamaguiConfig {}
}

export default tamaguiConfig;
