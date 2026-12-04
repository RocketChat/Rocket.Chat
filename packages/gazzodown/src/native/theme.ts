import palette from '@rocket.chat/fuselage-tokens/dist/colors.json';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import { Platform, type TextStyle } from 'react-native';

// ponytail: light theme only; swap to a theme-aware lookup when dark mode lands
const font = fontTokens.light;
const stroke = strokeTokens.light;
const surface = surfaceTokens.light;

export const body: TextStyle = { fontSize: 14, lineHeight: 20, color: font.default };
export const mono = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
export const colors = {
	link: font.info,
	codeBg: surface.hover,
	codeBorder: stroke.extraLight,
	quoteBar: stroke.light,
	muted: font.hint,
	mention: font.info,
	mentionBg: palette.b100,
};
export const headingSize = { 1: 28, 2: 24, 3: 20, 4: 16 } as const;
