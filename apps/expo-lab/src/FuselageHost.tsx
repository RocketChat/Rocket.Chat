import { FuselageProvider } from '@rocket.chat/fuselage';
import { useFonts } from 'expo-font';
import type { ReactNode } from 'react';
import { LogBox, Pressable, Text, View, useColorScheme } from 'react-native';

import iconFont from '../../../packages/icons/dist/font/rocketchat.ttf';
import { useTheme } from './chat/theme';

LogBox.ignoreAllLogs();

type Props = { title: string; onBack?: () => void; children: ReactNode };

export function FuselageHost({ title, onBack, children }: Props) {
	const [fontsReady] = useFonts({ RocketChat: iconFont });
	const scheme = useColorScheme();
	const theme = useTheme();

	if (!fontsReady) return null;

	return (
		<FuselageProvider theme={scheme === 'dark' ? 'dark' : 'light'}>
			<View style={{ flex: 1, paddingTop: 64, paddingHorizontal: 16 }}>
				{onBack ? (
					<Pressable onPress={onBack} testID='back'>
						<Text style={{ fontSize: 16, paddingBottom: 4, color: theme.font.default }}>{`< Back  ${title}`}</Text>
					</Pressable>
				) : (
					<Text style={{ fontSize: 18, fontWeight: '700', paddingBottom: 8, color: theme.font.default }}>{title}</Text>
				)}
				{children}
			</View>
		</FuselageProvider>
	);
}
