import { Button } from '@rocket.chat/fuselage';
import { useEndpoint, useStream, useUser } from '@rocket.chat/ui-contexts';
import { useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ChatMessage } from '../types';
import { Composer, useComposer } from './Composer';
import { MessageActions, useToggleReaction } from './MessageActions';
import { MessageRow, messageLink, upsert } from './MessageRow';
import { useSDK, type RoomRef } from './sdk';
import { useTheme } from './theme';

type Props = { room: RoomRef; parent: ChatMessage; onBack: () => void; onOpenUser: (username: string) => void };

export function ThreadScreen({ room, parent: initialParent, onBack, onOpenUser }: Props) {
	const theme = useTheme();
	const { serverUrl, uid, token } = useSDK();
	const user = useUser();
	const username = user?.username;
	const getThreadMessages = useEndpoint('GET', '/v1/chat.getThreadMessages');
	const subscribeRoomMessages = useStream('room-messages');
	const subscribeNotifyRoom = useStream('notify-room');
	const [parent, setParent] = useState(initialParent);
	const [replies, setReplies] = useState<ChatMessage[]>([]);
	const [actionTarget, setActionTarget] = useState<ChatMessage>();
	const toggleReaction = useToggleReaction();
	const headers = { 'X-User-Id': uid, 'X-Auth-Token': token };
	const tmid = initialParent._id;

	const { draft, setDraft, editing, send, startEdit, cancelEdit, quote } = useComposer({
		rid: room.rid,
		tmid,
		onSent: (sent) => setReplies((current) => upsert(current, sent)),
	});

	useEffect(() => {
		let live = true;
		void getThreadMessages({ tmid })
			.then(({ messages }) => live && setReplies((current) => upsert(current, messages)))
			.catch(() => undefined);
		const unsubMessages = subscribeRoomMessages(room.rid, (message) => {
			if (message._id === tmid) setParent(upsert([], [message as unknown as ChatMessage])[0]);
			else if (message.tmid === tmid) setReplies((current) => upsert(current, [message as unknown as ChatMessage]));
		});
		const unsubDelete = subscribeNotifyRoom(`${room.rid}/deleteMessage`, ({ _id }: { _id: string }) =>
			setReplies((current) => current.filter((m) => m._id !== _id)),
		);
		return () => {
			live = false;
			unsubMessages();
			unsubDelete();
		};
	}, [getThreadMessages, subscribeRoomMessages, subscribeNotifyRoom, room.rid, tmid]);

	const renderMessage = (message: ChatMessage, sequential: boolean) => (
		<MessageRow
			message={message}
			sequential={sequential}
			serverUrl={serverUrl}
			headers={headers}
			username={username}
			onLongPress={setActionTarget}
			onToggleReaction={(target, emoji) => void toggleReaction(target, emoji)}
			onOpenUser={onOpenUser}
		/>
	);

	return (
		<KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
			<View style={styles.header}>
				<Button icon='arrow-back' square size='small' onPress={onBack} />
				<Text style={[styles.title, { color: theme.font.default }]}>Thread</Text>
			</View>
			<FlatList
				style={styles.list}
				data={replies}
				inverted
				keyExtractor={(m) => m._id}
				renderItem={({ item }) => renderMessage(item, false)}
				ListFooterComponent={
					<View style={[styles.parent, { borderBottomColor: theme.surface.neutral }]}>{renderMessage(parent, false)}</View>
				}
			/>
			<Composer draft={draft} onChangeText={setDraft} onSend={send} editing={!!editing} onCancelEdit={cancelEdit} />
			{actionTarget && (
				<MessageActions
					message={actionTarget}
					onClose={() => setActionTarget(undefined)}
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

	title: { flex: 1, fontSize: 18, fontWeight: '700' },
	list: { flex: 1 },
	parent: { borderBottomWidth: 1, paddingBottom: 8, marginBottom: 8 },
});
