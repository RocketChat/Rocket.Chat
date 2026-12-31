import { TamaguiProvider } from '@tamagui/core';
import type { ReactNode } from 'react';

import type { Themes } from './components/PaletteStyleTag';
import { tamaguiConfig } from './tamagui.config';

export type FuselageProviderProps = {
	/**
	 * Default is `light`.
	 */
	theme?: Themes;
	children?: ReactNode;
};

/**
 * Gives a React Native app Fuselage's components in the given theme. Render it once, above every Fuselage component.
 */
export function FuselageProvider({ theme = 'light', children }: FuselageProviderProps) {
	return (
		<TamaguiProvider config={tamaguiConfig} defaultTheme={theme}>
			{children}
		</TamaguiProvider>
	);
}
