import palette from '@rocket.chat/fuselage-tokens/dist/colors.json';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import { Platform, useColorScheme, type TextStyle } from 'react-native';

type ThemeKey = 'light' | 'dark';

const bodyFor = (theme: ThemeKey): TextStyle => ({ fontSize: 14, lineHeight: 20, color: fontTokens[theme].default });
const colorsFor = (theme: ThemeKey) => ({
	link: fontTokens[theme].info,
	codeBg: surfaceTokens[theme].hover,
	codeBorder: strokeTokens[theme].extraLight,
	quoteBar: strokeTokens[theme].light,
	muted: fontTokens[theme].hint,
	mention: fontTokens[theme].info,
	mentionBg: theme === 'dark' ? '#1e3a5f' : palette.b100,
	mentionAll: theme === 'dark' ? '#d88892' : '#9f2222',
	mentionAllBg: theme === 'dark' ? '#3d1519' : '#fdecec',
});

export const body = bodyFor('light');
export const mono = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
export const colors = colorsFor('light');
export const headingSize = { 1: 28, 2: 24, 3: 20, 4: 16 } as const;

export function useMarkupTheme() {
	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
	const scheme = useColorScheme();
	const theme: ThemeKey = scheme === 'dark' ? 'dark' : 'light';
	return { body: bodyFor(theme), colors: colorsFor(theme) };
}
