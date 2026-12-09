import { TamaguiProvider } from '@tamagui/core';
import { useFonts } from 'expo-font';
import type { ReactNode } from 'react';
import { LogBox, Pressable, Text, View } from 'react-native';

import { tamaguiConfig } from '../../../packages/fuselage/src/tamagui.config';
import iconFont from '../../../packages/icons/dist/font/rocketchat.ttf';

LogBox.ignoreAllLogs();

type Props = { title: string; onBack?: () => void; children: ReactNode };

export function FuselageHost({ title, onBack, children }: Props) {
	const [fontsReady] = useFonts({ RocketChat: iconFont });

	if (!fontsReady) return null;

	return (
		<TamaguiProvider config={tamaguiConfig} defaultTheme='light'>
			<View style={{ flex: 1, paddingTop: 64, paddingHorizontal: 16 }}>
				{onBack ? (
					<Pressable onPress={onBack} testID='back'>
						<Text style={{ fontSize: 16, paddingBottom: 4 }}>{`< Back  ${title}`}</Text>
					</Pressable>
				) : (
					<Text style={{ fontSize: 18, fontWeight: '700', paddingBottom: 8 }}>{title}</Text>
				)}
				{children}
			</View>
		</TamaguiProvider>
	);
}
