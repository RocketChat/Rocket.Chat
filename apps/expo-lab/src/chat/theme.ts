import { useColorScheme } from 'react-native';

const light = {
	surface: '#fff',
	surfaceHover: '#f2f3f5',
	surfaceNeutral: '#e4e7ea',
	text: '#2f343d',
	textSecondary: '#6c727a',
	textDisabled: '#9ea2a8',
	border: '#cbced1',
	accent: '#1d74f5',
	accentLight: '#e8f1ff',
	destructive: '#f5455c',
	destructiveLight: '#fdd',
	destructiveDark: '#c00',
	warningLight: '#fff8e0',
	warning: '#ffd21f',
	statusOnline: '#2de0a5',
	statusAway: '#f5b70b',
	overlay: 'rgba(0,0,0,0.4)',
	white: '#fff',
};

const dark: typeof light = {
	surface: '#1f2329',
	surfaceHover: '#2f343d',
	surfaceNeutral: '#3a3f47',
	text: '#e4e7ea',
	textSecondary: '#9ea2a8',
	textDisabled: '#6c727a',
	border: '#3a3f47',
	accent: '#589bf5',
	accentLight: '#1e3a5f',
	destructive: '#f5455c',
	destructiveLight: '#3d1519',
	destructiveDark: '#ff6b7a',
	warningLight: '#3d3517',
	warning: '#ffd21f',
	statusOnline: '#2de0a5',
	statusAway: '#f5b70b',
	overlay: 'rgba(0,0,0,0.6)',
	white: '#fff',
};

export type Theme = typeof light;

export function useTheme(): Theme {
	const scheme = useColorScheme();
	return scheme === 'dark' ? dark : light;
}
