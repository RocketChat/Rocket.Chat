import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { useAuth, ChatProvider } from './ChatProvider';
import { LoginScreen } from './LoginScreen';
import { RoomScreen } from './RoomScreen';
import { RoomsScreen } from './RoomsScreen';
import type { RoomRef } from './sdk';

function Screens({ onExit }: { onExit: () => void }) {
	const { status } = useAuth();
	const [room, setRoom] = useState<RoomRef>();

	return (
		<View style={{ flex: 1, paddingTop: 64, paddingHorizontal: 16 }}>
			{status === 'restoring' && <ActivityIndicator />}
			{(status === 'loggedOut' || status === 'connecting') && (
				<>
					<Pressable onPress={onExit}>
						<Text style={{ fontSize: 15, color: '#1d74f5' }}>{'< Home'}</Text>
					</Pressable>
					<LoginScreen />
				</>
			)}
			{status === 'loggedIn' && (room ? <RoomScreen room={room} onBack={() => setRoom(undefined)} /> : <RoomsScreen onOpen={setRoom} />)}
		</View>
	);
}

export function ChatApp({ onExit }: { onExit: () => void }) {
	return (
		<ChatProvider>
			<Screens onExit={onExit} />
		</ChatProvider>
	);
}
