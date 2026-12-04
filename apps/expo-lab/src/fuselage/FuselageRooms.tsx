import {
	SidebarItem,
	SidebarItemAvatarWrapper,
	SidebarItemBadge,
	SidebarItemCol,
	SidebarItemContent,
	SidebarItemIcon,
	SidebarItemRow,
	SidebarItemTimestamp,
	SidebarItemTitle,
} from '@rocket.chat/fuselage';
import { FlatList, Text as RNText, TouchableOpacity, View } from 'react-native';

import { AppAvatar } from '../AppAvatar';

import { roomAvatarUrl, type RoomItem } from '../api';
import { measure } from '../layoutDebug';
import type { Session } from '../session';
import { useRooms } from '../useRooms';

type Props = { session: Session; onOpen: (room: RoomItem) => void; onLogout: () => void; onGallery: () => void };

const roomIcon = { c: 'hash', p: 'hashtag-lock', d: 'at', l: 'headset' } as const;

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

function RoomRow({ item, session, onOpen }: { item: RoomItem; session: Session; onOpen: (room: RoomItem) => void }) {
	const highlighted = item.unread > 0;
	return (
		<TouchableOpacity activeOpacity={0.7} onPress={() => onOpen(item)}>
			<View pointerEvents='none'>
			<SidebarItem is='div' highlighted={highlighted}>
				<SidebarItemAvatarWrapper>
					<AppAvatar url={roomAvatarUrl(session, item)} size='x36' />
				</SidebarItemAvatarWrapper>
				<SidebarItemCol>
					<SidebarItemRow>
						<SidebarItemIcon icon={roomIcon[item.t]} />
						<SidebarItemTitle>{item.title}</SidebarItemTitle>
						<SidebarItemTimestamp>{formatTimestamp(item.lm)}</SidebarItemTimestamp>
					</SidebarItemRow>
					<SidebarItemRow>
						<SidebarItemContent>{subtitle(item)}</SidebarItemContent>
						{highlighted && <SidebarItemBadge variant='primary'>{item.unread}</SidebarItemBadge>}
					</SidebarItemRow>
				</SidebarItemCol>
			</SidebarItem>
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
