import {
	Icon,
	Button,
	Message,
	MessageBody,
	MessageContainer,
	MessageHeader,
	MessageLeftContainer,
	MessageName,
	MessageTimestamp,
	MessageUsername,
	MessageReactions,
	MessageReaction,
	MessageReactionEmoji,
	MessageReactionCounter,
	MessageMetrics,
	MessageMetricsReply,
	MessageSystem,
	MessageSystemBlock,
	MessageSystemBody,
	MessageSystemContainer,
	MessageSystemName,
	MessageSystemTimestamp,
	ThreadMessage,
	ThreadMessageBody,
	ThreadMessageContainer,
	ThreadMessageIconThread,
	ThreadMessageOrigin,
} from '@rocket.chat/fuselage';
import { UiKitMessage } from '@rocket.chat/fuselage-ui-kit';
import { Markup } from '@rocket.chat/gazzodown';
import {
	MessageComposer,
	MessageComposerInput,
	MessageComposerToolbar,
	MessageComposerToolbarSubmit,
	MessageComposerAction,
} from '@rocket.chat/ui-composer';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
	ActionSheetIOS,
	FlatList,
	Image,
	KeyboardAvoidingView,
	Modal,
	Platform,
	Pressable,
	Text as RNText,
	TouchableOpacity,
	View,
} from 'react-native';

import { AppAvatar } from '../AppAvatar';
import {
	loadHistory,
	postBlockAction,
	sendMessage,
	subscribeRoom,
	userAvatarUrl,
	type ChatMessage,
	type RoomItem,
	type UiKitBlockAction,
} from '../api';
import type { Session } from '../session';

const emojiMap: Record<string, string> = {
	':tada:': '🎉',
	':eyes:': '👀',
	':thumbsup:': '👍',
	':heart:': '❤️',
	':rocket:': '🚀',
	':fire:': '🔥',
};

const systemText: Record<string, (msg: string) => string> = {
	uj: () => 'joined the channel',
	ul: () => 'left the channel',
	au: (msg) => `added ${msg}`,
	ru: (msg) => `removed ${msg}`,
	room_changed_topic: (msg) => `changed the topic to: ${msg}`,
	room_changed_description: (msg) => `changed the description to: ${msg}`,
};

function formatTime(ts: string) {
	return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function SystemMessageRow({ message }: { message: ChatMessage }) {
	const handler = message.t ? systemText[message.t] : undefined;
	const body = handler ? handler(message.msg) : message.msg;

	return (
		<MessageSystem>
			<MessageSystemBlock>
				<Icon name='info-circled' size='x16' />
				<MessageSystemContainer>
					<MessageSystemName>{message.u.name || message.u.username}</MessageSystemName>
					<MessageSystemBody>{body}</MessageSystemBody>
				</MessageSystemContainer>
				<MessageSystemTimestamp>{formatTime(message.ts)}</MessageSystemTimestamp>
			</MessageSystemBlock>
		</MessageSystem>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ReactionsRow({ reactions }: { reactions: NonNullable<ChatMessage['reactions']> }) {
	return (
		<MessageReactions>
			{Object.entries(reactions).map(([name, { usernames }]) => (
				<MessageReaction key={name}>
					<MessageReactionEmoji name={name}>{emojiMap[name] ?? name}</MessageReactionEmoji>
					<MessageReactionCounter counter={usernames.length} />
				</MessageReaction>
			))}
		</MessageReactions>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ThreadMetricsRow({ tcount }: { tcount: number }) {
	return (
		<MessageMetrics>
			<MessageMetricsReply>
				{tcount} {tcount === 1 ? 'reply' : 'replies'}
			</MessageMetricsReply>
		</MessageMetrics>
	);
}

function resolveUrl(url: string, serverUrl: string): string {
	if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) return url;
	return `${serverUrl}${url.startsWith('/') ? '' : '/'}${url}`;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function AttachmentRow({ attachments, serverUrl }: { attachments: NonNullable<ChatMessage['attachments']>; serverUrl: string }) {
	return (
		<View style={{ gap: 4, marginTop: 4 }}>
			{attachments.map((attachment, i) => {
				const att = attachment as Record<string, unknown>;
				if (typeof att.image_url === 'string') {
					const dims = att.image_dimensions as { width: number; height: number } | undefined;
					const aspect = dims ? dims.width / dims.height : 16 / 9;
					return (
						<Image
							key={i}
							source={{ uri: resolveUrl(att.image_url, serverUrl) }}
							style={{ width: '100%', maxWidth: 300, aspectRatio: aspect, borderRadius: 4 }}
							resizeMode='cover'
						/>
					);
				}
				if (typeof att.audio_url === 'string') {
					return (
						<View
							key={i}
							style={{ flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, borderRadius: 4, backgroundColor: '#F2F3F5' }}
						>
							<Icon name='mic' size='x20' />
							<RNText style={{ fontSize: 13, flexShrink: 1 }} numberOfLines={1}>
								{'title' in attachment && attachment.title ? attachment.title : 'Audio message'}
							</RNText>
						</View>
					);
				}
				return (
					<View
						key={i}
						style={{
							flexDirection: 'row',
							alignItems: 'center',
							gap: 6,
							padding: 8,
							borderRadius: 4,
							borderWidth: 1,
							borderColor: '#E4E7EA',
						}}
					>
						<Icon name='attachment' size='x16' />
						<RNText style={{ fontSize: 13, color: '#1D74F5', flexShrink: 1 }} numberOfLines={1}>
							{'title' in attachment && attachment.title ? attachment.title : 'Attachment'}
						</RNText>
					</View>
				);
			})}
		</View>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function ThreadReplyRow({ message, session }: { message: ChatMessage; session: Session }) {
	const avatarUrl = userAvatarUrl(session, message.u.username ?? '');

	return (
		<ThreadMessage>
			<MessageLeftContainer>
				<AppAvatar url={avatarUrl} size='x24' />
			</MessageLeftContainer>
			<ThreadMessageContainer>
				<ThreadMessageOrigin>
					<ThreadMessageIconThread />
					<MessageName>{message.u.name || message.u.username}</MessageName>
					<MessageTimestamp>{formatTime(message.ts)}</MessageTimestamp>
				</ThreadMessageOrigin>
				<ThreadMessageBody>{message.msg}</ThreadMessageBody>
			</ThreadMessageContainer>
		</ThreadMessage>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function NormalMessageRow({
	message,
	session,
	onUserPress,
}: {
	message: ChatMessage;
	session: Session;
	onUserPress: (user: ChatMessage['u']) => void;
}) {
	const avatarUrl = userAvatarUrl(session, message.u.username ?? '');

	let body: ReactNode = null;
	if (message.md) {
		body = (
			<View style={{ paddingVertical: 2 }}>
				<Markup tokens={message.md} />
			</View>
		);
	} else if (message.msg) {
		body = <MessageBody>{message.msg}</MessageBody>;
	}

	return (
		<Message>
			<MessageLeftContainer>
				<TouchableOpacity onPress={() => onUserPress(message.u)}>
					<AppAvatar url={avatarUrl} />
				</TouchableOpacity>
			</MessageLeftContainer>
			<MessageContainer>
				<MessageHeader>
					<TouchableOpacity onPress={() => onUserPress(message.u)}>
						<MessageName>{message.u.name || message.u.username}</MessageName>
					</TouchableOpacity>
					{/* TODO(native-parity): render App/Bot badge when message.u includes role info */}
					{message.u.username && <MessageUsername>@{message.u.username}</MessageUsername>}
					<MessageTimestamp>{formatTime(message.ts)}</MessageTimestamp>
					{message.editedAt && <Icon name='edit' size='x12' />}
				</MessageHeader>
				{!(message.blocks && message.blocks.length > 0) && body}
				{message.blocks && message.blocks.length > 0 && (
					<UiKitMessage
						blocks={message.blocks}
						onAction={(action) => {
							if (action.appId) {
								postBlockAction(session, action as UiKitBlockAction, { rid: message.rid, mid: message._id }).catch((e) =>
									console.warn('uikit action failed', e),
								);
							}
						}}
					/>
				)}
				{message.attachments && message.attachments.length > 0 && (
					<AttachmentRow attachments={message.attachments} serverUrl={session.serverUrl} />
				)}
				{message.reactions && <ReactionsRow reactions={message.reactions} />}
				{message.tcount != null && message.tcount > 0 && <ThreadMetricsRow tcount={message.tcount} />}
			</MessageContainer>
		</Message>
	);
}

type Props = {
	session: Session;
	room: RoomItem;
	onBack: () => void;
};

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function UserCardSheet({
	user,
	avatarUrl,
	onClose,
}: {
	user: { _id: string; username?: string; name?: string };
	avatarUrl: string;
	onClose: () => void;
}) {
	return (
		<Modal transparent animationType='slide' onRequestClose={onClose}>
			<Pressable style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={onClose}>
				<Pressable style={{ backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 24, paddingBottom: 48 }}>
					<View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
						<AppAvatar url={avatarUrl} size='x48' />
						<View style={{ flexShrink: 1 }}>
							{user.name && <RNText style={{ fontSize: 18, fontWeight: '700' }}>{user.name}</RNText>}
							{user.username && <RNText style={{ fontSize: 14, color: '#6C727A' }}>@{user.username}</RNText>}
						</View>
					</View>
				</Pressable>
			</Pressable>
		</Modal>
	);
}

const messageActions = ['Reply in thread', 'React', 'Quote', 'Copy text', 'Cancel'];

function showMessageActions(message: ChatMessage) {
	if (Platform.OS === 'ios') {
		ActionSheetIOS.showActionSheetWithOptions(
			{ options: messageActions, cancelButtonIndex: messageActions.length - 1, title: message.u.name || message.u.username },
			(index) => {
				if (index !== messageActions.length - 1) {
					console.log('action', messageActions[index], message._id);
				}
			},
		);
	}
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function FuselageRoom({ session, room, onBack }: Props) {
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [loading, setLoading] = useState(true);
	const [cardUser, setCardUser] = useState<ChatMessage['u'] | null>(null);
	const [text, setText] = useState('');
	const [sending, setSending] = useState(false);

	const onUserPress = useCallback((user: ChatMessage['u']) => setCardUser(user), []);

	const handleSend = useCallback(() => {
		const msg = text.trim();
		if (!msg || sending) return;
		setSending(true);
		sendMessage(session, room.rid, msg)
			.then(() => setText(''))
			.catch(() => undefined)
			.finally(() => setSending(false));
	}, [text, sending, session, room.rid]);

	useEffect(() => {
		let cancelled = false;
		setLoading(true);
		loadHistory(session, room)
			.then((history) => !cancelled && setMessages(history))
			.catch(() => undefined)
			.finally(() => !cancelled && setLoading(false));

		const sub = subscribeRoom(session, room.rid, (incoming) => {
			if (!cancelled) {
				setMessages((prev) => {
					const exists = prev.some((m) => m._id === incoming._id);
					if (exists) return prev.map((m) => (m._id === incoming._id ? incoming : m));
					return [incoming, ...prev];
				});
			}
		});

		return () => {
			cancelled = true;
			sub.stop();
		};
	}, [session, room]);

	return (
		<KeyboardAvoidingView
			style={{ flex: 1, paddingTop: 64 }}
			behavior={Platform.OS === 'ios' ? 'padding' : undefined}
			keyboardVerticalOffset={0}
		>
			<View style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
				<TouchableOpacity onPress={onBack}>
					<RNText style={{ fontSize: 16 }}>{'< Back'}</RNText>
				</TouchableOpacity>
				<RNText style={{ fontSize: 18, fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>
					{room.title}
				</RNText>
			</View>
			{loading && <RNText style={{ padding: 12 }}>Loading messages...</RNText>}
			<FlatList
				data={messages}
				keyExtractor={(m) => m._id}
				inverted
				renderItem={({ item }) => {
					let row: ReactNode;
					if (item.t) row = <SystemMessageRow message={item} />;
					else if (item.tmid) row = <ThreadReplyRow message={item} session={session} />;
					else row = <NormalMessageRow message={item} session={session} onUserPress={onUserPress} />;
					return <TouchableOpacity activeOpacity={0.8} onLongPress={() => showMessageActions(item)}>{row}</TouchableOpacity>;
				}}
			/>
			{cardUser && (
				<UserCardSheet user={cardUser} avatarUrl={userAvatarUrl(session, cardUser.username ?? '')} onClose={() => setCardUser(null)} />
			)}
			<MessageComposer style={{ borderWidth: 1, borderColor: '#cbced1', borderRadius: 4, marginHorizontal: 12, marginBottom: 8 }}>
				<MessageComposerInput placeholder='Message…' value={text} onChangeText={setText} disabled={sending} />
				<MessageComposerToolbar>
					<View style={{ flexDirection: 'row', alignItems: 'center' }}>
						<MessageComposerAction icon='emoji' />
						<MessageComposerAction icon='plus' />
					</View>
					<MessageComposerToolbarSubmit>
						<Button icon='send' variant='primary' small disabled={!text.trim() || sending} onPress={handleSend} />
					</MessageComposerToolbarSubmit>
				</MessageComposerToolbar>
			</MessageComposer>
		</KeyboardAvoidingView>
	);
}
