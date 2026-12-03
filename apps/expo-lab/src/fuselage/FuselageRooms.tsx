import { FlatList, Pressable, Text as RNText, View } from 'react-native';
import { Icon, Tag } from '@rocket.chat/fuselage';

import { AppAvatar } from '../AppAvatar';
import { roomAvatarUrl, type RoomItem } from '../api';
import type { Session } from '../session';
import { measure } from '../layoutDebug';
import { useRooms } from '../useRooms';

type Props = { session: Session; onOpen: (room: RoomItem) => void; onLogout: () => void; onGallery: () => void };

const roomIcon = { c: 'hash', p: 'hashtag-lock', d: 'at', l: 'headset' } as const;

const headerBtn = { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 4, backgroundColor: '#e4e7ea' } as const;
const headerBtnText = { fontSize: 14, fontWeight: '500' as const, color: '#2f343d' } as const;

function RoomRow({ item, session, onOpen }: { item: RoomItem; session: Session; onOpen: (room: RoomItem) => void }) {
	return (
		<Pressable
			onPress={() => onOpen(item)}
			style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 }}
		>
			<AppAvatar url={roomAvatarUrl(session, item)} />
			<Icon name={roomIcon[item.t]} size='x16' />
			<RNText style={{ fontSize: 15, flexShrink: 1, fontWeight: item.unread > 0 ? '700' : '400' }} numberOfLines={1}>
				{item.title}
			</RNText>
			<View style={{ flex: 1 }} />
			{item.t === 'p' && <Tag>private</Tag>}
			{item.unread > 0 && (
				<View style={{ backgroundColor: '#1D74F5', borderRadius: 10, minWidth: 20, paddingHorizontal: 6, alignItems: 'center' }}>
					<RNText style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{item.unread}</RNText>
				</View>
			)}
		</Pressable>
	);
}

export function FuselageRooms({ session, onOpen, onLogout, onGallery }: Props) {
	const { rooms, error } = useRooms(session);

	return (
		<View style={{ flex: 1, paddingTop: 64 }}>
			<View style={{ padding: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
				<RNText style={{ fontSize: 20, fontWeight: '700' }}>Rooms</RNText>
				<View style={{ flexDirection: 'row', gap: 8 }}>
					<Pressable onPress={onGallery} style={headerBtn}>
						<RNText style={headerBtnText}>Components</RNText>
					</Pressable>
					<Pressable onPress={onLogout} style={headerBtn}>
						<RNText style={headerBtnText}>Sign out</RNText>
					</Pressable>
				</View>
			</View>
			{error && <RNText style={{ color: 'crimson', padding: 12 }}>{error}</RNText>}
			{!rooms && !error && <RNText style={{ padding: 12 }}>Loading...</RNText>}
			<FlatList
				onLayout={measure('rooms-list')}
				data={rooms}
				keyExtractor={(r) => r.rid}
				renderItem={({ item }) => (
					<View onLayout={measure('row')}>
						<RoomRow item={item} session={session} onOpen={onOpen} />
					</View>
				)}
			/>
		</View>
	);
}
