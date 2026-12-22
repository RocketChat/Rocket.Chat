import buttonTokens from '@rocket.chat/fuselage-tokens/dist/button.json';
import colorTokens from '@rocket.chat/fuselage-tokens/dist/colors.json';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import statusTokens from '@rocket.chat/fuselage-tokens/dist/status.json';
import statusBulletTokens from '@rocket.chat/fuselage-tokens/dist/statusBullet.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import { useColorScheme } from 'react-native';

type ThemeKey = 'light' | 'dark';

function build(t: ThemeKey) {
	return {
		surface: surfaceTokens[t],
		font: fontTokens[t],
		stroke: strokeTokens[t],
		button: buttonTokens[t],
		status: statusTokens[t],
		statusBullet: statusBulletTokens[t],
		colors: colorTokens,
	};
}

const themes = { light: build('light'), dark: build('dark') } as const;

export type Theme = (typeof themes)['light'];

export function useTheme(): Theme {
	const scheme = useColorScheme();
	return scheme === 'dark' ? themes.dark : themes.light;
}
