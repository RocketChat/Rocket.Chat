import { createTamagui, createTokens } from '@tamagui/core';

import { animations } from './tamagui.animations';
import { media as conditions } from './tamagui.media';
import { media as breakpoints, themes, tokens, webTokens } from './tamagui.tokens';

/** The one set of tokens and themes the web and native clients share. */
export const tamaguiConfig = createTamagui({
	tokens: createTokens(process.env.TAMAGUI_TARGET === 'native' ? tokens : webTokens),
	themes,
	media: { ...breakpoints, ...conditions },
	settings: {
		addThemeClassName: false,
		// a literal color is a type error unless it is a theme key or a CSS keyword, and a literal radius or layer unless it is a token or a number; a size or a spacing also takes a number or any CSS length (`auto`, `%`, `rem`, `px`, `vw`, `calc()`)
		allowedStyleValues: {
			color: 'strict-web',
			radius: 'strict-web',
			zIndex: 'strict-web',
			size: 'somewhat-strict-web',
			space: 'somewhat-strict-web',
		},
	},
	...(animations ? { animations } : {}),
});

type FuselageTamaguiConfig = typeof tamaguiConfig;

declare module '@tamagui/core' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type -- module augmentation registers the config type by extending it, with no members of its own
	interface TamaguiCustomConfig extends FuselageTamaguiConfig {}
}

export default tamaguiConfig;
