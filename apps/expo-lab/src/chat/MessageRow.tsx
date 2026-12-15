import type { IMessage } from '@rocket.chat/core-typings';
import {
	Message,
	MessageBody,
	MessageContainer,
	MessageHeader,
	MessageLeftContainer,
	MessageName,
	MessageTimestamp,
} from '@rocket.chat/fuselage';
import { UiKitMessage } from '@rocket.chat/fuselage-ui-kit';
import type { UiKitAction } from '@rocket.chat/fuselage-ui-kit';
import { Markup } from '@rocket.chat/gazzodown';
import { useCallback } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppAvatar } from '../AppAvatar';
import type { ChatMessage } from '../types';
import { ReactionPills } from './MessageActions';
import { useSDK, userAvatarUrl, type RoomRef } from './sdk';
import { useTheme } from './theme';

// Over DDP a Date arrives as { $date }, over REST as an ISO string
export const timeOf = (ts: unknown): number => {
	const raw = typeof ts === 'object' && ts !== null && '$date' in ts ? ts.$date : ts;
	return new Date(raw as string | number).getTime();
};

// Stream payloads are typed with Dates but arrive serialized like REST ones, so both are the ChatMessage shape at runtime
const asChat = (message: IMessage | ChatMessage) => ({ ...message, ts: new Date(timeOf(message.ts)).toISOString() }) as ChatMessage;

export const upsert = (list: ChatMessage[], incoming: (IMessage | ChatMessage)[]) => {
	const byId = new Map(list.map((m) => [m._id, m]));
	for (const message of incoming) byId.set(message._id, asChat(message));
	return [...byId.values()].sort((a, b) => timeOf(b.ts) - timeOf(a.ts));
};

const timeAgo = (ts: unknown): string => {
	const diff = Date.now() - timeOf(ts);
	const minutes = Math.floor(diff / 60_000);
	if (minutes < 1) return 'now';
	if (minutes < 60) return `${minutes}m`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours}h`;
	const days = Math.floor(hours / 24);
	return `${days}d`;
};

export const messageLink = (serverUrl: string, room: RoomRef, message: ChatMessage) => {
	const path = room.t === 'd' ? `direct/${room.rid}` : `${room.t === 'p' ? 'group' : 'channel'}/${encodeURIComponent(room.name)}`;
	return `${serverUrl}/${path}?msg=${message._id}`;
};

const systemText = (message: ChatMessage) => {
	switch (message.t) {
		case 'uj':
			return 'joined the channel';
		case 'ul':
			return 'left the channel';
		case 'au':
			return `added ${message.msg}`;
		case 'ru':
			return `removed ${message.msg}`;
		case 'room_changed_topic':
			return `changed topic to: ${message.msg}`;
		case 'room_changed_description':
			return `changed description to: ${message.msg}`;
		case 'room_changed_announcement':
			return `changed announcement to: ${message.msg}`;
		default:
			return message.t;
	}
};

type RowProps = {
	message: ChatMessage;
	sequential: boolean;
	serverUrl: string;
	headers: Record<string, string>;
	username?: string;
	onLongPress: (message: ChatMessage) => void;
	onToggleReaction: (message: ChatMessage, emoji: string) => void;
	onOpenUser: (username: string) => void;
	onOpenThread?: (message: ChatMessage) => void;
};

function useUiKitAction(messageId: string, rid: string) {
	const { sdk } = useSDK();
	return useCallback(
		(action: UiKitAction) => {
			const appId = action.appId || 'core';
			const triggerId = `${Date.now()}`;
			(sdk.rest.post as Function)(`/apps/ui.interaction/${appId}`, {
				type: 'blockAction',
				actionId: action.actionId,
				container: { type: 'message', id: messageId },
				payload: { blockId: action.blockId ?? '', value: action.value ?? '' },
				mid: messageId,
				rid,
				triggerId,
			}).catch(() => undefined);
		},
		[sdk, messageId, rid],
	);
}

export function MessageRow({
	message,
	sequential,
	serverUrl,
	headers,
	username,
	onLongPress,
	onToggleReaction,
	onOpenUser,
	onOpenThread,
}: RowProps) {
	const theme = useTheme();
	const images = (message.attachments ?? []).flatMap((a) => ('image_url' in a && a.image_url ? [a.image_url] : []));
	const time = new Date(timeOf(message.ts)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
	const onAction = useUiKitAction(message._id, message.rid);
	const author = message.u.username;
	const openAuthor = () => author && onOpenUser(author);

	if (message.t) {
		return <Text style={[styles.system, { color: theme.font.secondaryInfo }]}>{`${author} ${systemText(message)}`}</Text>;
	}

	return (
		<Pressable onLongPress={() => onLongPress(message)}>
			<Message>
				<MessageLeftContainer>
					{sequential ? (
						<View style={styles.avatarGap} />
					) : (
						<Pressable onPress={openAuthor}>
							<AppAvatar url={userAvatarUrl(serverUrl, author ?? '')} headers={headers} />
						</Pressable>
					)}
				</MessageLeftContainer>
				<MessageContainer>
					{!sequential && (
						<MessageHeader>
							<Pressable onPress={openAuthor}>
								<MessageName>{message.u.name || author}</MessageName>
							</Pressable>
							<MessageTimestamp>{time}</MessageTimestamp>
						</MessageHeader>
					)}
					{message.md ? (
						<View style={styles.body}>
							<Markup tokens={message.md} />
						</View>
					) : message.msg ? (
						<MessageBody>{message.msg}</MessageBody>
					) : null}
					{message.blocks && message.blocks.length > 0 && <UiKitMessage blocks={message.blocks} onAction={onAction} />}
					{images.map((path) => (
						<Image
							key={path}
							source={{ uri: path.startsWith('http') ? path : `${serverUrl}${path}`, headers }}
							style={styles.image}
							resizeMode='cover'
						/>
					))}
					<ReactionPills reactions={message.reactions} onToggle={(emoji) => onToggleReaction(message, emoji)} />
					{!!message.tcount && onOpenThread && (
						<Pressable onPress={() => onOpenThread(message)} style={styles.threadBar}>
							<View style={[styles.threadButton, { backgroundColor: theme.button.backgroundPrimaryDefault }]}>
								<Text style={styles.threadButtonText}>View thread</Text>
							</View>
							<Text style={[styles.threadCount, { color: theme.font.secondaryInfo }]}>
								{`${message.tcount} ${message.tcount === 1 ? 'reply' : 'replies'}${message.tlm ? `, ${timeAgo(message.tlm)}` : ''}`}
							</Text>
						</Pressable>
					)}
				</MessageContainer>
			</Message>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	avatarGap: { width: 36 },
	body: { paddingVertical: 2 },
	image: { width: 240, height: 160, borderRadius: 4, marginTop: 4 },
	system: { fontSize: 12, fontStyle: 'italic', textAlign: 'center', paddingVertical: 6 },
	threadBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
	threadButton: { borderRadius: 4, paddingHorizontal: 8, paddingVertical: 4 },
	threadButtonText: { color: '#fff', fontSize: 12, fontWeight: '600' },
	threadCount: { fontSize: 12 },
});
