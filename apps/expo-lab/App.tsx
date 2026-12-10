import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Gallery } from './src/Gallery';
import { ChatApp } from './src/chat/ChatApp';

type Screen = 'home' | 'gallery' | 'chat';

export default function App() {
	const [screen, setScreen] = useState<Screen>('home');

	if (screen === 'gallery') return <Gallery onBack={() => setScreen('home')} />;
	if (screen === 'chat') return <ChatApp onExit={() => setScreen('home')} />;

	return (
		<View style={{ flex: 1, justifyContent: 'center', gap: 12, paddingHorizontal: 24 }}>
			{(['gallery', 'chat'] as const).map((target) => (
				<Pressable
					key={target}
					onPress={() => setScreen(target)}
					style={{ backgroundColor: '#1d74f5', borderRadius: 4, paddingVertical: 14, alignItems: 'center' }}
				>
					<Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>{target === 'gallery' ? 'Gallery' : 'Chat'}</Text>
				</Pressable>
			))}
		</View>
	);
}
