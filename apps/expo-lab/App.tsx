import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';

import { Gallery } from './src/Gallery';
import { Sweep } from './src/Sweep';
import type { RoomItem } from './src/api';
import { mockStart } from './src/chatConfig';
import { mockRooms } from './src/mockData';
import { login, signOutWithPrompts, useRestoreSession, type Session, type SignOutUi } from './src/session';

const signOutUi: SignOutUi = {
	askRevoke: () =>
		new Promise((resolve) =>
			Alert.alert(
				'Also revoke this session on the server?',
				'This older saved session may be a personal access token that other integrations also use. Revoking it would sign them out too.',
				[
					{ text: 'Only sign out here', onPress: () => resolve(false) },
					{ text: 'Revoke', style: 'destructive', onPress: () => resolve(true) },
				],
				{ cancelable: false },
			),
		),
	clearFailed: (canRetry) =>
		new Promise((resolve) =>
			Alert.alert(
				'Could not clear the saved session',
				'You may be signed in again the next time you open the app.',
				[...(canRetry ? [{ text: 'Try again', onPress: () => resolve(true) }] : []), { text: 'Dismiss', onPress: () => resolve(false) }],
				{ cancelable: false },
			),
		),
};

type Screen = 'home' | 'sweep' | 'gallery' | 'fuselage';

const initial: Screen = process.env.EXPO_PUBLIC_SWEEP === '1' ? 'sweep' : 'home';

export default function App() {
	const [screen, setScreen] = useState<Screen>(initial);
	const [session, setSession] = useState<Session>();
	const [room, setRoom] = useState<RoomItem | undefined>(mockStart === 'room' ? mockRooms[0] : undefined);

	useEffect(() => {
		if (mockStart)
			void login('https://mock.invalid', { kind: 'token', userId: 'mock', token: 'mock' }, () => Promise.reject(new Error('no code'))).then(
				setSession,
			);
	}, []);

	const restoration = useRestoreSession();
	useEffect(() => {
		if (restoration.state.status === 'restored') setSession(restoration.state.session);
	}, [restoration.state]);

	const signingOut = useRef(false);
	const logout = async () => {
		if (signingOut.current) return;
		signingOut.current = true;
		try {
			const leaving = session;
			restoration.skip();
			setRoom(undefined);
			setSession(undefined);
			await signOutWithPrompts(leaving, signOutUi);
		} finally {
			signingOut.current = false;
		}
	};

	const home = () => {
		setScreen('home');
		setRoom(undefined);
	};

	if (screen === 'sweep') return <Sweep onBack={home} />;
	if (screen === 'gallery') return <Gallery onBack={home} />;

	if (screen === 'fuselage') {
		const { status } = restoration.state;
		if (!session && (status === 'restoring' || status === 'restored' || status === 'offline')) {
			return (
				<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
					{status === 'offline' ? (
						<>
							<Text style={{ fontSize: 16 }}>Could not reach the server</Text>
							<Pressable onPress={restoration.retry} style={{ padding: 12, borderWidth: 1, borderColor: '#999', borderRadius: 6 }}>
								<Text>Retry</Text>
							</Pressable>
							<Pressable
								onPress={() => {
									restoration.skip();
									setScreen('home');
								}}
							>
								<Text style={{ color: '#555' }}>Back</Text>
							</Pressable>
						</>
					) : (
						<>
							<ActivityIndicator />
							<Text>Restoring session</Text>
						</>
					)}
				</View>
			);
		}

		const { FuselageChat } = require('./src/fuselage/FuselageChat') as typeof import('./src/fuselage/FuselageChat');
		return (
			<FuselageChat
				session={session}
				room={room}
				onSession={setSession}
				onOpen={setRoom}
				onBack={() => setRoom(undefined)}
				onLogout={logout}
			/>
		);
	}

	return (
		<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
			<Pressable onPress={() => setScreen('fuselage')} testID='open-fuselage'>
				<Text style={{ fontSize: 18 }}>Fuselage (login + catalog)</Text>
			</Pressable>
			<Pressable onPress={() => setScreen('sweep')} testID='open-sweep'>
				<Text style={{ fontSize: 18 }}>Component sweep</Text>
			</Pressable>
			<Pressable onPress={() => setScreen('gallery')} testID='open-gallery'>
				<Text style={{ fontSize: 18 }}>Gallery</Text>
			</Pressable>
		</View>
	);
}
