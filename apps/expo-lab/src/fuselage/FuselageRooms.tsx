import { FlatList, Image, Text as RNText, TouchableOpacity, View } from 'react-native';

import { roomAvatarUrl, type RoomItem } from '../api';
import { measure } from '../layoutDebug';
import type { Session } from '../session';
import { useRooms } from '../useRooms';

type Props = { session: Session; onOpen: (room: RoomItem) => void; onLogout: () => void; onGallery: () => void };

const roomIconGlyph = { c: '', p: '', d: '', l: '' } as const;

function formatTimestamp(iso?: string): string {
	if (!iso) return '';
	const date = new Date(iso);
	const now = new Date();
	const isToday = date.toDateString() === now.toDateString();
	if (isToday) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
	const yesterday = new Date(now);
	yesterday.setDate(yesterday.getDate() - 1);
	if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
	return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function subtitle(item: RoomItem): string {
	if (!item.lastMessageText) return '';
	const prefix = item.t !== 'd' && item.lastMessageUser ? `${item.lastMessageUser}: ` : '';
	const text = item.lastMessageText.replace(/\n/g, ' ');
	return `${prefix}${text}`;
}

const headerBtn = { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 4, backgroundColor: '#e4e7ea' } as const;
const headerBtnText = { fontSize: 14, fontWeight: '500' as const, color: '#2f343d' } as const;

// Pure RN — Tamagui styled components steal touch from parent TouchableOpacity on native
function RoomRow({ item, session, onOpen }: { item: RoomItem; session: Session; onOpen: (room: RoomItem) => void }) {
	const sub = subtitle(item);
	const highlighted = item.unread > 0;
	return (
		<TouchableOpacity
			activeOpacity={0.7}
			onPress={() => onOpen(item)}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				paddingHorizontal: 16,
				paddingVertical: 8,
				gap: 8,
				backgroundColor: highlighted ? '#F2F3F5' : undefined,
			}}
		>
			<Image
				source={{ uri: roomAvatarUrl(session, item) }}
				style={{ width: 36, height: 36, borderRadius: 4 }}
			/>
			<View style={{ flex: 1, minWidth: 0 }}>
				<View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
					<RNText style={{ fontFamily: 'RocketChat', fontSize: 16, color: highlighted ? '#2f343d' : '#6C727A' }}>
						{roomIconGlyph[item.t]}
					</RNText>
					<RNText
						numberOfLines={1}
						style={{ flex: 1, fontSize: 14, fontWeight: highlighted ? '700' : '400', color: '#2f343d' }}
					>
						{item.title}
					</RNText>
					<RNText style={{ fontSize: 12, color: '#9EA2A8' }}>{formatTimestamp(item.lm)}</RNText>
				</View>
				<View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
					<RNText numberOfLines={1} style={{ flex: 1, fontSize: 13, color: '#6C727A' }}>
						{sub}
					</RNText>
					{item.unread > 0 && (
						<View style={{ backgroundColor: '#156FF5', borderRadius: 10, minWidth: 20, paddingHorizontal: 6, paddingVertical: 2, alignItems: 'center' }}>
							<RNText style={{ fontSize: 11, fontWeight: '700', color: '#fff' }}>{item.unread}</RNText>
						</View>
					)}
				</View>
			</View>
		</TouchableOpacity>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function FuselageRooms({ session, onOpen, onLogout, onGallery }: Props) {
	const { rooms, error } = useRooms(session);

	return (
		<View style={{ flex: 1, paddingTop: 64 }}>
			<View style={{ padding: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
				<RNText style={{ fontSize: 20, fontWeight: '700' }}>Rooms</RNText>
				<View style={{ flexDirection: 'row', gap: 8 }}>
					<TouchableOpacity onPress={onGallery} style={headerBtn}>
						<RNText style={headerBtnText}>Components</RNText>
					</TouchableOpacity>
					<TouchableOpacity onPress={onLogout} style={headerBtn}>
						<RNText style={headerBtnText}>Sign out</RNText>
					</TouchableOpacity>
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
