import { useEndpoint, useStream } from '@rocket.chat/ui-contexts';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppAvatar } from '../AppAvatar';
import type { RoomItem } from '../types';
import { useAuth } from './ChatProvider';
import { roomAvatarUrl, useSDK, userAvatarUrl, type RoomRef } from './sdk';
import { useTheme } from './theme';

type SearchResult = { key: string; title: string; avatar: string; open: () => void };

const epoch = new Date(0).toISOString();

const toDate = (v: unknown): Date => {
	if (v instanceof Date) return v;
	if (typeof v === 'string' || typeof v === 'number') return new Date(v);
	if (v && typeof v === 'object' && '$date' in v) return new Date((v as { $date: number }).$date);
	return new Date(0);
};

const safeISO = (v: unknown): string => {
	try {
		const d = toDate(v);
		if (isNaN(d.getTime())) return epoch;
		return d.toISOString();
	} catch {
		return epoch;
	}
};

const previewOf = (room: { lastMessage?: { msg?: string; u?: { username?: string } } }) => ({
	lastMessageText: room.lastMessage?.msg,
	lastMessageUser: room.lastMessage?.u?.username,
});

const subscriptionToItem = (sub: {
	rid: string;
	t: RoomItem['t'];
	name: string;
	fname?: string;
	unread?: number;
	ts: unknown;
	ls?: unknown;
}): RoomItem => ({
	rid: sub.rid,
	t: sub.t,
	name: sub.name,
	title: sub.fname || sub.name,
	unread: sub.unread ?? 0,
	sortKey: safeISO(sub.ts),
	ls: sub.ls ? safeISO(sub.ls) : undefined,
});

const formatTime = (iso?: string) => {
	if (!iso) return '';
	const date = new Date(iso);
	return date.toDateString() === new Date().toDateString()
		? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
		: date.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

export function RoomsScreen({ onOpen }: { onOpen: (room: RoomRef) => void }) {
	const theme = useTheme();
	const { serverUrl, uid, token } = useSDK();
	const headers = useMemo(() => ({ 'X-User-Id': uid, 'X-Auth-Token': token }), [uid, token]);
	const { logout } = useAuth();
	const [rooms, setRooms] = useState<Record<string, RoomItem>>({});
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string>();
	const [refreshing, setRefreshing] = useState(false);
	const [query, setQuery] = useState('');
	const [results, setResults] = useState<SearchResult[]>([]);

	const getSubscriptions = useEndpoint('GET', '/v1/subscriptions.get');
	const getRooms = useEndpoint('GET', '/v1/rooms.get');
	const getSpotlight = useEndpoint('GET', '/v1/spotlight');
	const createDM = useEndpoint('POST', '/v1/im.create');
	const subscribeNotifyUser = useStream('notify-user');

	const load = useCallback(async () => {
		const [subs, roomList] = await Promise.all([
			getSubscriptions({}),
			getRooms({ updatedSince: epoch }).catch(() => ({
				update: [] as { _id: string; lm?: unknown; lastMessage?: { msg?: string; u?: { username?: string } } }[],
			})),
		]);
		const byRid = new Map(roomList.update.map((room) => [room._id, room]));
		const next: Record<string, RoomItem> = {};
		for (const sub of subs.update) {
			if (sub.open === false) continue;
			const item = subscriptionToItem(sub);
			const room = byRid.get(sub.rid);
			if (room) {
				const preview = previewOf(room);
				const lm = room.lm ? safeISO(room.lm) : undefined;
				next[sub.rid] = { ...item, ...preview, ...(lm && { lm, sortKey: lm }) };
			} else {
				next[sub.rid] = item;
			}
		}
		setRooms(next);
	}, [getSubscriptions, getRooms]);

	useEffect(() => {
		setLoading(true);
		setError(undefined);
		void load()
			.then(() => setLoading(false))
			.catch((e) => {
				setError(String(e?.message ?? e));
				setLoading(false);
			});
	}, [load]);

	useEffect(() => {
		if (!uid) return;
		const unsubSubs = subscribeNotifyUser(`${uid}/subscriptions-changed`, (action, sub) => {
			setRooms((current) => {
				if (action === 'removed') {
					const { [sub.rid ?? '']: _removed, ...rest } = current;
					return rest;
				}
				const item = subscriptionToItem(sub);
				return { ...current, [sub.rid]: { ...item, ...current[sub.rid], unread: item.unread, title: item.title, ls: item.ls } };
			});
		});
		const unsubRooms = subscribeNotifyUser(`${uid}/rooms-changed`, (_action, room) => {
			setRooms((current) => {
				const previous = current[room._id];
				if (!previous) return current;
				const lm = room.lm ? safeISO(room.lm) : previous.lm;
				return { ...current, [room._id]: { ...previous, ...previewOf(room), lm, sortKey: lm ?? previous.sortKey } };
			});
		});
		return () => {
			unsubSubs();
			unsubRooms();
		};
	}, [subscribeNotifyUser, uid]);

	useEffect(() => {
		const text = query.trim();
		if (!text) {
			setResults([]);
			return;
		}
		let live = true;
		const timer = setTimeout(() => {
			void getSpotlight({ query: text })
				.then(({ rooms: foundRooms, users }) => {
					if (!live) return;
					setResults([
						...foundRooms.map((room) => {
							const ref: RoomRef = { rid: room._id, t: room.t, name: room.name ?? room.fname ?? '' };
							return { key: room._id, title: room.fname || ref.name, avatar: roomAvatarUrl(serverUrl, ref), open: () => onOpen(ref) };
						}),
						...users.map((user) => ({
							key: user._id,
							title: user.name || user.username,
							avatar: userAvatarUrl(serverUrl, user.username),
							open: () =>
								void createDM({ username: user.username }).then(({ room }) => onOpen({ rid: room.rid, t: 'd', name: user.username })),
						})),
					]);
				})
				.catch(() => undefined);
		}, 300);
		return () => {
			live = false;
			clearTimeout(timer);
		};
	}, [query, getSpotlight, createDM, serverUrl, onOpen]);

	const sorted = useMemo(() => Object.values(rooms).sort((a, b) => b.sortKey.localeCompare(a.sortKey)), [rooms]);

	const refresh = async () => {
		setRefreshing(true);
		await load().catch(() => undefined);
		setRefreshing(false);
	};

	return (
		<View style={[styles.container, { backgroundColor: theme.surface.light }]}>
			<View style={styles.header}>
				<Text style={[styles.title, { color: theme.font.default }]}>Rooms</Text>
				<Pressable onPress={() => void logout()}>
					<Text style={[styles.link, { color: theme.button.backgroundPrimaryDefault }]}>Logout</Text>
				</Pressable>
			</View>
			<TextInput
				value={query}
				onChangeText={setQuery}
				placeholder='Search rooms and people'
				style={[styles.search, { borderColor: theme.stroke.light, color: theme.font.default }]}
				placeholderTextColor={theme.font.disabled}
				autoCapitalize='none'
				autoCorrect={false}
			/>
			{error && (
				<Pressable onPress={() => void load().catch(() => undefined)} style={styles.errorRow}>
					<Text style={[styles.errorText, { color: theme.font.danger }]}>{error}</Text>
					<Text style={[styles.link, { color: theme.button.backgroundPrimaryDefault }]}>Tap to retry</Text>
				</Pressable>
			)}
			{loading && !refreshing && <ActivityIndicator style={{ paddingVertical: 24 }} />}
			{query.trim() ? (
				<FlatList
					data={results}
					keyExtractor={(item) => item.key}
					keyboardShouldPersistTaps='handled'
					renderItem={({ item }) => (
						<Pressable onPress={item.open} style={styles.row}>
							<AppAvatar url={item.avatar} headers={headers} />
							<Text style={[styles.name, { color: theme.font.default }]} numberOfLines={1}>
								{item.title}
							</Text>
						</Pressable>
					)}
				/>
			) : (
				<FlatList
					data={sorted}
					keyExtractor={(item) => item.rid}
					refreshing={refreshing}
					onRefresh={refresh}
					renderItem={({ item }) => (
						<Pressable onPress={() => onOpen(item)} style={styles.row}>
							<AppAvatar url={roomAvatarUrl(serverUrl, item)} headers={headers} />
							<View style={styles.body}>
								<Text style={[styles.name, { color: theme.font.default }, item.unread > 0 && styles.bold]} numberOfLines={1}>
									{item.title}
								</Text>
								{item.lastMessageText !== undefined && (
									<Text style={[styles.preview, { color: theme.font.secondaryInfo }]} numberOfLines={1}>
										{item.lastMessageUser ? `${item.lastMessageUser}: ` : ''}
										{item.lastMessageText}
									</Text>
								)}
							</View>
							<View style={styles.meta}>
								<Text style={[styles.time, { color: theme.font.secondaryInfo }]}>{formatTime(item.lm)}</Text>
								{item.unread > 0 && (
									<View style={[styles.badge, { backgroundColor: theme.button.backgroundPrimaryDefault }]}>
										<Text style={[styles.badgeText, { color: theme.colors.white }]}>{item.unread}</Text>
									</View>
								)}
							</View>
						</Pressable>
					)}
				/>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1 },
	header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8 },
	title: { fontSize: 24, fontWeight: '700' },
	link: { fontSize: 15 },
	search: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15, marginBottom: 8 },
	row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
	body: { flex: 1, minWidth: 0 },
	name: { flex: 1, fontSize: 16 },
	bold: { fontWeight: '700' },
	preview: { fontSize: 13 },
	meta: { alignItems: 'flex-end', gap: 4 },
	time: { fontSize: 12 },
	badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
	badgeText: { fontSize: 12, fontWeight: '700' },
	errorRow: { paddingVertical: 12, paddingHorizontal: 8, borderRadius: 4, marginBottom: 8, gap: 4 },
	errorText: { fontSize: 13 },
});
