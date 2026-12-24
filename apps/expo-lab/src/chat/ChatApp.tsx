import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ChatMessage } from '../types';
import { useAuth, ChatProvider } from './ChatProvider';
import { DiscussionsScreen } from './DiscussionsScreen';
import { LoginScreen } from './LoginScreen';
import { MembersScreen } from './MembersScreen';
import { NotificationPrefsScreen } from './NotificationPrefsScreen';
import { PinnedStarredScreen } from './PinnedStarredScreen';
import { RoomInfoScreen } from './RoomInfoScreen';
import { RoomScreen } from './RoomScreen';
import { RoomsScreen } from './RoomsScreen';
import { SearchScreen } from './SearchScreen';
import { ServerProvider } from './ServerProvider';
import { ThreadScreen } from './ThreadScreen';
import { UserCard } from './UserCard';
import { UserProvider } from './UserProvider';
import { useSDK, type RoomRef } from './sdk';
import { useTheme } from './theme';

type RoomView =
	| { kind: 'room' }
	| { kind: 'thread'; parent: ChatMessage }
	| { kind: 'members' }
	| { kind: 'info' }
	| { kind: 'search' }
	| { kind: 'pinned' }
	| { kind: 'starred' }
	| { kind: 'discussions' }
	| { kind: 'notifications' };

function LoggedIn() {
	const { sdk, serverUrl, uid } = useSDK();
	const { logout } = useAuth();
	const [room, setRoom] = useState<RoomRef>();
	const [view, setView] = useState<RoomView>({ kind: 'room' });
	const [userCard, setUserCard] = useState<string>();

	const openRoom = (next: RoomRef | undefined) => {
		setRoom(next);
		setView({ kind: 'room' });
		setUserCard(undefined);
	};

	const openDm = (username: string) =>
		void sdk.rest
			.post('/v1/im.create', { username })
			.then(({ room: dm }) => openRoom({ rid: dm.rid, t: 'd', name: username }))
			.catch(() => undefined);

	const backToRoom = () => setView({ kind: 'room' });

	return (
		<ServerProvider sdk={sdk} serverUrl={serverUrl}>
			<UserProvider sdk={sdk} userId={uid} logout={logout}>
				<View style={room ? hiddenStyle : visibleStyle}>
					<RoomsScreen onOpen={openRoom} />
				</View>
				{room && (
					<>
						{view.kind === 'thread' && <ThreadScreen room={room} parent={view.parent} onBack={backToRoom} onOpenUser={setUserCard} />}
						{view.kind === 'members' && <MembersScreen room={room} onBack={backToRoom} onMessage={openDm} />}
						{view.kind === 'info' && <RoomInfoScreen room={room} onBack={backToRoom} />}
						{view.kind === 'search' && <SearchScreen room={room} onBack={backToRoom} onOpenUser={setUserCard} />}
						{view.kind === 'discussions' && <DiscussionsScreen room={room} onBack={backToRoom} onOpenRoom={openRoom} />}
						{view.kind === 'notifications' && <NotificationPrefsScreen room={room} onBack={backToRoom} />}
						{(view.kind === 'pinned' || view.kind === 'starred') && (
							<PinnedStarredScreen room={room} mode={view.kind} onBack={backToRoom} onOpenUser={setUserCard} />
						)}
						{view.kind === 'room' && (
							<RoomScreen
								key={room.rid}
								room={room}
								onBack={() => openRoom(undefined)}
								onOpenThread={(parent) => setView({ kind: 'thread', parent })}
								onOpenMembers={() => setView({ kind: 'members' })}
								onOpenInfo={() => setView({ kind: 'info' })}
								onOpenSearch={() => setView({ kind: 'search' })}
								onOpenPinned={() => setView({ kind: 'pinned' })}
								onOpenStarred={() => setView({ kind: 'starred' })}
								onOpenDiscussions={() => setView({ kind: 'discussions' })}
								onOpenNotifications={() => setView({ kind: 'notifications' })}
								onOpenUser={setUserCard}
							/>
						)}
						{userCard && <UserCard username={userCard} onClose={() => setUserCard(undefined)} onMessage={openDm} />}
					</>
				)}
			</UserProvider>
		</ServerProvider>
	);
}

function Screens({ onExit }: { onExit: () => void }) {
	const theme = useTheme();
	const { status } = useAuth();

	return (
		<View style={{ flex: 1, paddingTop: 64, paddingHorizontal: 16, backgroundColor: theme.surface.light }}>
			{status === 'restoring' && <ActivityIndicator />}
			{(status === 'loggedOut' || status === 'connecting') && (
				<>
					<Pressable onPress={onExit}>
						<Text style={{ fontSize: 15, color: theme.button.backgroundPrimaryDefault }}>{'< Home'}</Text>
					</Pressable>
					<LoginScreen />
				</>
			)}
			{status === 'loggedIn' && <LoggedIn />}
		</View>
	);
}

const hiddenStyle = StyleSheet.flatten({ position: 'absolute' as const, width: 0, height: 0, overflow: 'hidden' as const });
const visibleStyle = StyleSheet.flatten({ flex: 1 });

export function ChatApp({ onExit }: { onExit: () => void }) {
	return (
		<ChatProvider>
			<Screens onExit={onExit} />
		</ChatProvider>
	);
}
