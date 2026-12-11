import { TamaguiProvider, Theme } from '@tamagui/core';
import { useFonts } from 'expo-font';
import type { ReactNode } from 'react';
import { LogBox, Pressable, Text, View, useColorScheme } from 'react-native';

import { useTheme } from './chat/theme';
import { tamaguiConfig } from '../../../packages/fuselage/src/tamagui.config';
import iconFont from '../../../packages/icons/dist/font/rocketchat.ttf';

LogBox.ignoreAllLogs();

type Props = { title: string; onBack?: () => void; children: ReactNode };

export function FuselageHost({ title, onBack, children }: Props) {
	const [fontsReady] = useFonts({ RocketChat: iconFont });
	const scheme = useColorScheme();
	const themeKey = scheme === 'dark' ? 'dark' : 'light';
	const theme = useTheme();

	if (!fontsReady) return null;

	return (
		<TamaguiProvider config={tamaguiConfig} defaultTheme={themeKey}>
			<Theme name={themeKey}>
				<View style={{ flex: 1, paddingTop: 64, paddingHorizontal: 16, backgroundColor: theme.surface.light }}>
					{onBack ? (
						<Pressable onPress={onBack} testID='back'>
							<Text style={{ fontSize: 16, paddingBottom: 4, color: theme.font.default }}>{`< Back  ${title}`}</Text>
						</Pressable>
					) : (
						<Text style={{ fontSize: 18, fontWeight: '700', paddingBottom: 8, color: theme.font.default }}>{title}</Text>
					)}
					{children}
				</View>
			</Theme>
		</TamaguiProvider>
	);
}
