import type { IMessage } from '@rocket.chat/core-typings';
import { Button, Message, MessageBody, MessageContainer, MessageHeader, MessageLeftContainer, MessageName, MessageTimestamp } from '@rocket.chat/fuselage';
import { Markup } from '@rocket.chat/gazzodown';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppAvatar } from '../AppAvatar';
import type { ChatMessage } from '../types';
import { useSDK, userAvatarUrl, type ChatSDK, type RoomRef } from './sdk';

const PAGE = 50;
const GROUP_WINDOW_MS = 300_000;
const TYPING_IDLE_MS = 3000;

// Over DDP a Date arrives as { $date }, over REST as an ISO string
const timeOf = (ts: unknown): number => {
	const raw = typeof ts === 'object' && ts !== null && '$date' in ts ? ts.$date : ts;
	return new Date(raw as string | number).getTime();
};

// Stream payloads are typed with Dates but arrive serialized like REST ones, so both are the ChatMessage shape at runtime
const asChat = (message: IMessage | ChatMessage) => ({ ...message, ts: new Date(timeOf(message.ts)).toISOString() }) as ChatMessage;

const upsert = (list: ChatMessage[], incoming: (IMessage | ChatMessage)[]) => {
	const byId = new Map(list.map((m) => [m._id, m]));
	for (const message of incoming) byId.set(message._id, asChat(message));
	return [...byId.values()].sort((a, b) => timeOf(b.ts) - timeOf(a.ts));
};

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

type RowProps = { message: ChatMessage; sequential: boolean; serverUrl: string; headers: Record<string, string> };

function MessageRow({ message, sequential, serverUrl, headers }: RowProps) {
	const images = (message.attachments ?? []).flatMap((a) => ('image_url' in a && a.image_url ? [a.image_url] : []));
	const time = new Date(timeOf(message.ts)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

	return (
		<Message>
			<MessageLeftContainer>
				{sequential ? <View style={styles.avatarGap} /> : <AppAvatar url={userAvatarUrl(serverUrl, message.u.username ?? '')} />}
			</MessageLeftContainer>
			<MessageContainer>
				{!sequential && (
					<MessageHeader>
						<MessageName>{message.u.name || message.u.username}</MessageName>
						<MessageTimestamp>{time}</MessageTimestamp>
					</MessageHeader>
				)}
				{message.md ? (
					<View style={styles.body}>
						<Markup tokens={message.md} />
					</View>
				) : (
					<MessageBody>{message.msg}</MessageBody>
				)}
				{images.map((path) => (
					<Image
						key={path}
						source={{ uri: path.startsWith('http') ? path : `${serverUrl}${path}`, headers }}
						style={styles.image}
						resizeMode='cover'
					/>
				))}
			</MessageContainer>
		</Message>
	);
}

export function RoomScreen({ room, onBack }: { room: RoomRef; onBack: () => void }) {
	const { sdk, serverUrl, uid, token } = useSDK();
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [typing, setTyping] = useState<string[]>([]);
	const [draft, setDraft] = useState('');
	const loadingMore = useRef(false);
	const exhausted = useRef(false);
	const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const username = sdk.account.user?.username;
	const headers = { 'X-User-Id': uid, 'X-Auth-Token': token };

	useEffect(() => {
		let live = true;
		void fetchHistory(sdk, room)
			.then((page) => {
				if (!live) return;
				exhausted.current = page.length < PAGE;
				setMessages((current) => upsert(current, page));
			})
			.catch(() => undefined);
		const messageSub = sdk.stream('room-messages', room.rid, (message) => setMessages((current) => upsert(current, [message])));
		const typingSub = sdk.stream('notify-room', `${room.rid}/typing`, (who, isTyping) =>
			setTyping((current) => (isTyping ? [...new Set([...current, who])] : current.filter((name) => name !== who))),
		);
		return () => {
			live = false;
			messageSub.stop();
			typingSub.stop();
		};
	}, [sdk, room]);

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

	const send = async () => {
		const msg = draft.trim();
		if (!msg) return;
		setDraft('');
		stopTyping();
		try {
			const { message } = await sdk.rest.post('/v1/chat.sendMessage', { message: { rid: room.rid, msg } });
			setMessages((current) => upsert(current, [message]));
		} catch {
			setDraft(msg);
		}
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
					return <MessageRow message={item} sequential={sequential} serverUrl={serverUrl} headers={headers} />;
				}}
			/>
			{others.length > 0 && <Text style={styles.typing}>{`${others.join(', ')} ${others.length > 1 ? 'are' : 'is'} typing...`}</Text>}
			<View style={styles.composer}>
				<TextInput value={draft} onChangeText={onChangeText} placeholder='Message' style={styles.input} multiline />
				<Button variant='primary' disabled={!draft.trim()} onPress={send}>
					Send
				</Button>
			</View>
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1 },
	header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 8 },
	link: { fontSize: 15, color: '#1d74f5' },
	title: { flex: 1, fontSize: 18, fontWeight: '700' },
	list: { flex: 1 },
	avatarGap: { width: 36 },
	body: { paddingVertical: 2 },
	image: { width: 240, height: 160, borderRadius: 4, marginTop: 4 },
	typing: { fontSize: 12, color: '#6c727a', paddingVertical: 4 },
	composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingVertical: 8 },
	input: { flex: 1, maxHeight: 120, borderWidth: 1, borderColor: '#cbced1', borderRadius: 4, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15 },
});
