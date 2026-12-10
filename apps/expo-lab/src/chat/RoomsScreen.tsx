import { useEndpoint, useStream, useUserId } from '@rocket.chat/ui-contexts';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppAvatar } from '../AppAvatar';
import type { RoomItem } from '../types';
import { useAuth } from './ChatProvider';
import { roomAvatarUrl, useSDK, userAvatarUrl, type RoomRef } from './sdk';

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

const subscriptionToItem = (sub: { rid: string; t: RoomItem['t']; name: string; fname?: string; unread?: number; ts: unknown; ls?: unknown }): RoomItem => ({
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
	const { sdk, serverUrl, uid } = useSDK();
	const { logout } = useAuth();
	const [rooms, setRooms] = useState<Record<string, RoomItem>>({});
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string>();
	const [refreshing, setRefreshing] = useState(false);
	const [query, setQuery] = useState('');
	const [results, setResults] = useState<SearchResult[]>([]);

	const load = useCallback(async () => {
		let subs: Awaited<ReturnType<typeof sdk.rest.get<'/v1/subscriptions.get'>>>;
		try {
			subs = await sdk.rest.get('/v1/subscriptions.get', {});
		} catch (e: unknown) {
			if (e && typeof e === 'object' && 'status' in e) {
				const r = e as { status: number; statusText?: string; text?: () => Promise<string> };
				const body = typeof r.text === 'function' ? await r.text().catch(() => '') : '';
				throw new Error(`subscriptions.get ${r.status} ${r.statusText ?? ''} ${body}`.trim());
			}
			throw e;
		}

		const next: Record<string, RoomItem> = {};
		for (const sub of subs.update) {
			if (sub.open === false) continue;
			next[sub.rid] = subscriptionToItem(sub);
		}
		setRooms(next);

		sdk.rest
			.get('/v1/rooms.get', { updatedSince: epoch })
			.then((roomList) => {
				const byRid = new Map(roomList.update.map((room) => [room._id, room]));
				setRooms((current) => {
					const enriched = { ...current };
					for (const [rid, item] of Object.entries(enriched)) {
						const room = byRid.get(rid);
						if (room) {
							enriched[rid] = {
								...item,
								...previewOf(room),
								...(room.lm && { lm: safeISO(room.lm), sortKey: safeISO(room.lm) }),
							};
						}
					}
					return enriched;
				});
			})
			.catch(() => undefined);
	}, [sdk]);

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
		const subs = sdk.stream('notify-user', `${uid}/subscriptions-changed`, (action, sub) => {
			setRooms((current) => {
				if (action === 'removed') {
					const { [sub.rid ?? '']: _removed, ...rest } = current;
					return rest;
				}
				const item = subscriptionToItem(sub);
				return { ...current, [sub.rid]: { ...item, ...current[sub.rid], unread: item.unread, title: item.title, ls: item.ls } };
			});
		});
		const roomsChanged = sdk.stream('notify-user', `${uid}/rooms-changed`, (_action, room) => {
			setRooms((current) => {
				const previous = current[room._id];
				if (!previous) return current;
				const lm = room.lm ? safeISO(room.lm) : previous.lm;
				return { ...current, [room._id]: { ...previous, ...previewOf(room), lm, sortKey: lm ?? previous.sortKey } };
			});
		});
		return () => {
			subs.stop();
			roomsChanged.stop();
		};
	}, [sdk, uid]);

	useEffect(() => {
		const text = query.trim();
		if (!text) {
			setResults([]);
			return;
		}
		let live = true;
		const timer = setTimeout(() => {
			void sdk.rest
				.get('/v1/spotlight', { query: text })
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
								void sdk.rest.post('/v1/im.create', { username: user.username }).then(({ room }) => onOpen({ rid: room.rid, t: 'd', name: user.username })),
						})),
					]);
				})
				.catch(() => undefined);
		}, 300);
		return () => {
			live = false;
			clearTimeout(timer);
		};
	}, [query, sdk, serverUrl, onOpen]);

	const sorted = useMemo(() => Object.values(rooms).sort((a, b) => b.sortKey.localeCompare(a.sortKey)), [rooms]);

	const refresh = async () => {
		setRefreshing(true);
		await load().catch(() => undefined);
		setRefreshing(false);
	};

	return (
		<View style={styles.container}>
			<View style={styles.header}>
				<Text style={styles.title}>Rooms</Text>
				<Pressable onPress={() => void logout()}>
					<Text style={styles.link}>Logout</Text>
				</Pressable>
			</View>
			<TextInput
				value={query}
				onChangeText={setQuery}
				placeholder='Search rooms and people'
				style={styles.search}
				autoCapitalize='none'
				autoCorrect={false}
			/>
			{error && (
				<Pressable onPress={() => void load().catch(() => undefined)} style={styles.errorRow}>
					<Text style={styles.errorText}>{error}</Text>
					<Text style={styles.link}>Tap to retry</Text>
				</Pressable>
			)}
			{loading && !refreshing && (
				<ActivityIndicator style={{ paddingVertical: 24 }} />
			)}
			{query.trim() ? (
				<FlatList
					data={results}
					keyExtractor={(item) => item.key}
					keyboardShouldPersistTaps='handled'
					renderItem={({ item }) => (
						<Pressable onPress={item.open} style={styles.row}>
							<AppAvatar url={item.avatar} />
							<Text style={styles.name} numberOfLines={1}>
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
							<AppAvatar url={roomAvatarUrl(serverUrl, item)} />
							<View style={styles.body}>
								<Text style={[styles.name, item.unread > 0 && styles.bold]} numberOfLines={1}>
									{item.title}
								</Text>
								{item.lastMessageText !== undefined && (
									<Text style={styles.preview} numberOfLines={1}>
										{item.lastMessageUser ? `${item.lastMessageUser}: ` : ''}
										{item.lastMessageText}
									</Text>
								)}
							</View>
							<View style={styles.meta}>
								<Text style={styles.time}>{formatTime(item.lm)}</Text>
								{item.unread > 0 && (
									<View style={styles.badge}>
										<Text style={styles.badgeText}>{item.unread}</Text>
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
	link: { fontSize: 15, color: '#1d74f5' },
	search: { borderWidth: 1, borderColor: '#cbced1', borderRadius: 4, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15, marginBottom: 8 },
	row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
	body: { flex: 1, minWidth: 0 },
	name: { flex: 1, fontSize: 16 },
	bold: { fontWeight: '700' },
	preview: { fontSize: 13, color: '#6c727a' },
	meta: { alignItems: 'flex-end', gap: 4 },
	time: { fontSize: 12, color: '#6c727a' },
	badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: '#1d74f5', alignItems: 'center', justifyContent: 'center' },
	badgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
	errorRow: { paddingVertical: 12, paddingHorizontal: 8, backgroundColor: '#fdd', borderRadius: 4, marginBottom: 8, gap: 4 },
	errorText: { fontSize: 13, color: '#c00' },
});
