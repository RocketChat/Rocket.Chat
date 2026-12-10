import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ChatMessage } from '../types';
import { Composer, useComposer } from './Composer';
import { MessageActions, toggleReaction } from './MessageActions';
import { MessageRow, messageLink, timeOf, upsert } from './MessageRow';
import { useSDK, type ChatSDK, type RoomRef } from './sdk';

const PAGE = 50;
const GROUP_WINDOW_MS = 300_000;
const TYPING_IDLE_MS = 3000;

async function fetchHistory(sdk: ChatSDK, room: RoomRef, latest?: string): Promise<ChatMessage[]> {
	const params = { roomId: room.rid, count: PAGE, ...(latest && { latest }) };
	switch (room.t) {
		case 'p':
			return (await sdk.rest.get('/v1/groups.history', params)).messages;
		case 'd':
			return (await sdk.rest.get('/v1/im.history', params)).messages;
		default:
			return (await sdk.rest.get('/v1/channels.history', params)).messages;
	}
}

type Props = {
	room: RoomRef;
	onBack: () => void;
	onOpenThread: (message: ChatMessage) => void;
	onOpenMembers: () => void;
	onOpenUser: (username: string) => void;
};

export function RoomScreen({ room, onBack, onOpenThread, onOpenMembers, onOpenUser }: Props) {
	const { sdk, serverUrl, uid, token } = useSDK();
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [typing, setTyping] = useState<string[]>([]);
	const [actionTarget, setActionTarget] = useState<ChatMessage>();
	const loadingMore = useRef(false);
	const exhausted = useRef(false);
	const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const username = sdk.account.user?.username;
	const headers = { 'X-User-Id': uid, 'X-Auth-Token': token };

	const markRead = useCallback(() => void sdk.rest.post('/v1/subscriptions.read', { rid: room.rid }).catch(() => undefined), [sdk, room.rid]);

	const { draft, setDraft, editing, send, startEdit, cancelEdit, quote } = useComposer({
		rid: room.rid,
		onSent: (sent) => setMessages((current) => upsert(current, sent)),
	});

	useEffect(() => {
		let live = true;
		markRead();
		void fetchHistory(sdk, room)
			.then((page) => {
				if (!live) return;
				exhausted.current = page.length < PAGE;
				setMessages((current) => upsert(current, page));
			})
			.catch(() => undefined);
		const messageSub = sdk.stream('room-messages', room.rid, (message) => {
			setMessages((current) => upsert(current, [message]));
			markRead();
		});
		const deleteSub = sdk.stream('notify-room', `${room.rid}/deleteMessage`, ({ _id }) =>
			setMessages((current) => current.filter((m) => m._id !== _id)),
		);
		const typingSub = sdk.stream('notify-room', `${room.rid}/typing`, (who, isTyping) =>
			setTyping((current) => (isTyping ? [...new Set([...current, who])] : current.filter((name) => name !== who))),
		);
		return () => {
			live = false;
			messageSub.stop();
			deleteSub.stop();
			typingSub.stop();
		};
	}, [sdk, room, markRead]);

	const stopTyping = useCallback(() => {
		clearTimeout(typingTimer.current);
		typingTimer.current = undefined;
		if (username) void sdk.publish('notify-room', `${room.rid}/typing`, username, false).catch(() => undefined);
	}, [sdk, room.rid, username]);

	useEffect(() => stopTyping, [stopTyping]);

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
			const page = await fetchHistory(sdk, room, new Date(timeOf(oldest.ts)).toISOString());
			exhausted.current = page.length < PAGE;
			setMessages((current) => upsert(current, page));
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
		<KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
			<View style={styles.header}>
				<Pressable onPress={onBack}>
					<Text style={styles.link}>{'< Rooms'}</Text>
				</Pressable>
				<Text style={styles.title} numberOfLines={1}>
					{room.name}
				</Text>
				<Pressable onPress={onOpenMembers}>
					<Text style={styles.link}>Members</Text>
				</Pressable>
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
					return (
						<MessageRow
							message={item}
							sequential={sequential}
							serverUrl={serverUrl}
							headers={headers}
							username={username}
							onLongPress={setActionTarget}
							onToggleReaction={(message, emoji) => void toggleReaction(sdk, message, emoji, username)}
							onOpenUser={onOpenUser}
							onOpenThread={onOpenThread}
						/>
					);
				}}
			/>
			{others.length > 0 && <Text style={styles.typing}>{`${others.join(', ')} ${others.length > 1 ? 'are' : 'is'} typing...`}</Text>}
			<Composer draft={draft} onChangeText={onChangeText} onSend={onSend} editing={!!editing} onCancelEdit={cancelEdit} />
			{actionTarget && (
				<MessageActions
					message={actionTarget}
					username={username}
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
	header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 8 },
	link: { fontSize: 15, color: '#1d74f5' },
	title: { flex: 1, fontSize: 18, fontWeight: '700' },
	list: { flex: 1 },
	typing: { fontSize: 12, color: '#6c727a', paddingVertical: 4 },
});
