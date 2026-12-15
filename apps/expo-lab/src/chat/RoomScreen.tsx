import { Button } from '@rocket.chat/fuselage';
import { useEndpoint, useStream, useUser } from '@rocket.chat/ui-contexts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { ChatMessage } from '../types';
import { Composer, useComposer } from './Composer';
import { useFileUpload } from './FileUpload';
import { MentionAutocomplete } from './MentionAutocomplete';
import { MessageActions, useToggleReaction } from './MessageActions';
import { MessageRow, messageLink, timeOf, upsert } from './MessageRow';
import { useSDK, type RoomRef } from './sdk';
import { useTheme } from './theme';
import { useAppState } from './useAppState';

const PAGE = 50;
const GROUP_WINDOW_MS = 300_000;
const TYPING_IDLE_MS = 3000;

function useFetchHistory() {
	const getGroupsHistory = useEndpoint('GET', '/v1/groups.history');
	const getImHistory = useEndpoint('GET', '/v1/im.history');
	const getChannelsHistory = useEndpoint('GET', '/v1/channels.history');
	return useCallback(
		async (room: RoomRef, latest?: string): Promise<ChatMessage[]> => {
			const params = { roomId: room.rid, count: PAGE, ...(latest && { latest }) };
			switch (room.t) {
				case 'p':
					return (await getGroupsHistory(params)).messages;
				case 'd':
					return (await getImHistory(params)).messages;
				default:
					return (await getChannelsHistory(params)).messages;
			}
		},
		[getGroupsHistory, getImHistory, getChannelsHistory],
	);
}

const dayLabel = (ts: unknown) => {
	const date = new Date(timeOf(ts));
	const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86_400_000);
	if (days === 0) return 'Today';
	if (days === 1) return 'Yesterday';
	return date.toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' });
};

function Divider({ label, accent }: { label: string; accent?: boolean }) {
	const theme = useTheme();
	return (
		<View style={styles.divider}>
			<View style={[styles.line, { backgroundColor: accent ? theme.colors.r400 : theme.stroke.light }]} />
			<Text style={[styles.dividerText, { color: accent ? theme.colors.r400 : theme.font.secondaryInfo }]}>{label}</Text>
			<View style={[styles.line, { backgroundColor: accent ? theme.colors.r400 : theme.stroke.light }]} />
		</View>
	);
}

type Props = {
	room: RoomRef;
	onBack: () => void;
	onOpenThread: (message: ChatMessage) => void;
	onOpenMembers: () => void;
	onOpenInfo: () => void;
	onOpenSearch: () => void;
	onOpenPinned: () => void;
	onOpenStarred: () => void;
	onOpenDiscussions: () => void;
	onOpenNotifications: () => void;
	onOpenUser: (username: string) => void;
};

export function RoomScreen({
	room,
	onBack,
	onOpenThread,
	onOpenMembers,
	onOpenInfo,
	onOpenSearch,
	onOpenPinned,
	onOpenStarred,
	onOpenDiscussions,
	onOpenNotifications,
	onOpenUser,
}: Props) {
	const theme = useTheme();
	const { sdk, serverUrl, uid, token } = useSDK();
	const user = useUser();
	const username = user?.username;
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [typing, setTyping] = useState<string[]>([]);
	const [actionTarget, setActionTarget] = useState<ChatMessage>();
	const loadingMore = useRef(false);
	const exhausted = useRef(false);
	const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const headers = { 'X-User-Id': uid, 'X-Auth-Token': token };

	const postSubscriptionsRead = useEndpoint('POST', '/v1/subscriptions.read');
	const subscribeRoomMessages = useStream('room-messages');
	const subscribeNotifyRoom = useStream('notify-room');
	const toggleReaction = useToggleReaction();
	const fetchHistory = useFetchHistory();

	const markRead = useCallback(
		() => void postSubscriptionsRead({ rid: room.rid }).catch(() => undefined),
		[postSubscriptionsRead, room.rid],
	);

	const { draft, setDraft, editing, send, startEdit, cancelEdit, quote } = useComposer({
		rid: room.rid,
		onSent: (sent) => setMessages((current) => upsert(current, sent)),
	});

	const { pickImage } = useFileUpload(room.rid);

	useEffect(() => {
		let live = true;
		markRead();
		void fetchHistory(room)
			.then((page) => {
				if (!live) return;
				exhausted.current = page.length < PAGE;
				const mainMessages = page.filter((m) => !m.tmid);
				setMessages((current) => upsert(current, mainMessages));
			})
			.catch(() => undefined);
		const unsubMessages = subscribeRoomMessages(room.rid, (message) => {
			if (message.tmid) {
				setMessages((current) => current.map((m) => (m._id === message.tmid ? { ...m, tcount: (m.tcount ?? 0) + 1 } : m)));
				return;
			}
			setMessages((current) => upsert(current, [message]));
			markRead();
		});
		const unsubDelete = subscribeNotifyRoom(`${room.rid}/deleteMessage`, ({ _id }) =>
			setMessages((current) => current.filter((m) => m._id !== _id)),
		);
		const unsubTyping = subscribeNotifyRoom(`${room.rid}/typing`, (who, isTyping) =>
			setTyping((current) => (isTyping ? [...new Set([...current, who])] : current.filter((name) => name !== who))),
		);
		return () => {
			live = false;
			unsubMessages();
			unsubDelete();
			unsubTyping();
		};
	}, [fetchHistory, room, markRead, subscribeRoomMessages, subscribeNotifyRoom]);

	const stopTyping = useCallback(() => {
		clearTimeout(typingTimer.current);
		typingTimer.current = undefined;
		if (username) void sdk.publish('notify-room', `${room.rid}/typing`, username, false).catch(() => undefined);
	}, [sdk, room.rid, username]);

	useEffect(() => stopTyping, [stopTyping]);

	useAppState({ onForeground: markRead, onBackground: stopTyping });

	const onChangeText = (text: string) => {
		setDraft(text);
		if (!username) return;
		if (!typingTimer.current) void sdk.publish('notify-room', `${room.rid}/typing`, username, true).catch(() => undefined);
		clearTimeout(typingTimer.current);
		typingTimer.current = setTimeout(stopTyping, TYPING_IDLE_MS);
	};

	const loadMore = async () => {
		const oldest = messages.at(-1);
		if (!oldest || loadingMore.current || exhausted.current) return;
		loadingMore.current = true;
		try {
			const page = await fetchHistory(room, new Date(timeOf(oldest.ts)).toISOString());
			exhausted.current = page.length < PAGE;
			const mainMessages = page.filter((m) => !m.tmid);
			setMessages((current) => upsert(current, mainMessages));
		} catch {
			// next scroll to the top retries
		} finally {
			loadingMore.current = false;
		}
	};

	const onSend = () => {
		stopTyping();
		return send();
	};

	const others = typing.filter((name) => name !== username);

	return (
		<KeyboardAvoidingView
			style={[styles.container, { backgroundColor: theme.surface.light }]}
			behavior={Platform.OS === 'ios' ? 'padding' : undefined}
		>
			<View style={styles.header}>
				<Button icon='arrow-back' square size='small' onPress={onBack} />
				<Pressable style={styles.titleButton} onPress={onOpenInfo}>
					<Text style={[styles.title, { color: theme.font.default }]} numberOfLines={1}>
						{room.name}
					</Text>
				</Pressable>
				<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.headerActions}>
					<Button icon='magnifier' square size='small' onPress={onOpenSearch} />
					<Button icon='pin' square size='small' onPress={onOpenPinned} />
					<Button icon='star' square size='small' onPress={onOpenStarred} />
					<Button icon='balloons' square size='small' onPress={onOpenDiscussions} />
					<Button icon='bell' square size='small' onPress={onOpenNotifications} />
					<Button icon='members' square size='small' onPress={onOpenMembers} />
				</ScrollView>
			</View>
			<FlatList
				style={styles.list}
				data={messages}
				inverted
				keyExtractor={(m) => m._id}
				onEndReached={loadMore}
				onEndReachedThreshold={0.5}
				renderItem={({ item, index }) => {
					const older = messages[index + 1];
					const sequential =
						!!older && older.u._id === item.u._id && timeOf(item.ts) - timeOf(older.ts) < GROUP_WINDOW_MS && !item.tmid === !older.tmid;
					const newDay = !older || new Date(timeOf(older.ts)).toDateString() !== new Date(timeOf(item.ts)).toDateString();
					const lastSeen = room.ls ? timeOf(room.ls) : undefined;
					const firstUnread = lastSeen !== undefined && !!older && timeOf(item.ts) > lastSeen && timeOf(older.ts) <= lastSeen;
					return (
						<View>
							{firstUnread && <Divider label='New Messages' accent />}
							{newDay && <Divider label={dayLabel(item.ts)} />}
							<MessageRow
								message={item}
								sequential={sequential && !newDay && !firstUnread}
								serverUrl={serverUrl}
								headers={headers}
								username={username}
								onLongPress={setActionTarget}
								onToggleReaction={(message, emoji) => void toggleReaction(message, emoji)}
								onOpenUser={onOpenUser}
								onOpenThread={onOpenThread}
							/>
						</View>
					);
				}}
			/>
			{others.length > 0 && (
				<Text
					style={[styles.typing, { color: theme.font.secondaryInfo }]}
				>{`${others.join(', ')} ${others.length > 1 ? 'are' : 'is'} typing...`}</Text>
			)}
			<MentionAutocomplete draft={draft} onSelect={setDraft} />
			<Composer
				draft={draft}
				onChangeText={onChangeText}
				onSend={onSend}
				onAttach={() => void pickImage().catch(() => undefined)}
				editing={!!editing}
				onCancelEdit={cancelEdit}
			/>
			{actionTarget && (
				<MessageActions
					message={actionTarget}
					onClose={() => setActionTarget(undefined)}
					onReplyInThread={actionTarget.tmid ? undefined : () => onOpenThread(actionTarget)}
					onQuote={() => quote(messageLink(serverUrl, room, actionTarget))}
					onEdit={() => startEdit(actionTarget)}
				/>
			)}
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1 },
	header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 8 },
	headerActions: { gap: 4, alignItems: 'center' },
	titleButton: { flex: 1 },
	title: { fontSize: 18, fontWeight: '700' },
	list: { flex: 1, marginHorizontal: -16 },
	divider: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
	line: { flex: 1, height: StyleSheet.hairlineWidth },
	dividerText: { fontSize: 12 },
	typing: { fontSize: 12, paddingVertical: 4 },
});
