import { useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ChatMessage } from '../types';
import { Composer, useComposer } from './Composer';
import { MessageActions, toggleReaction } from './MessageActions';
import { MessageRow, messageLink, upsert } from './MessageRow';
import { useSDK, type RoomRef } from './sdk';

type Props = { room: RoomRef; parent: ChatMessage; onBack: () => void; onOpenUser: (username: string) => void };

export function ThreadScreen({ room, parent: initialParent, onBack, onOpenUser }: Props) {
	const { sdk, serverUrl, uid, token } = useSDK();
	const [parent, setParent] = useState(initialParent);
	const [replies, setReplies] = useState<ChatMessage[]>([]);
	const [actionTarget, setActionTarget] = useState<ChatMessage>();
	const username = sdk.account.user?.username;
	const headers = { 'X-User-Id': uid, 'X-Auth-Token': token };
	const tmid = initialParent._id;

	const { draft, setDraft, editing, send, startEdit, cancelEdit, quote } = useComposer({
		rid: room.rid,
		tmid,
		onSent: (sent) => setReplies((current) => upsert(current, sent)),
	});

	useEffect(() => {
		let live = true;
		void sdk.rest
			.get('/v1/chat.getThreadMessages', { tmid })
			.then(({ messages }) => live && setReplies((current) => upsert(current, messages)))
			.catch(() => undefined);
		const messageSub = sdk.stream('room-messages', room.rid, (message) => {
			if (message._id === tmid) setParent(upsert([], [message])[0]);
			else if (message.tmid === tmid) setReplies((current) => upsert(current, [message]));
		});
		const deleteSub = sdk.stream('notify-room', `${room.rid}/deleteMessage`, ({ _id }) =>
			setReplies((current) => current.filter((m) => m._id !== _id)),
		);
		return () => {
			live = false;
			messageSub.stop();
			deleteSub.stop();
		};
	}, [sdk, room.rid, tmid]);

	const renderMessage = (message: ChatMessage, sequential: boolean) => (
		<MessageRow
			message={message}
			sequential={sequential}
			serverUrl={serverUrl}
			headers={headers}
			username={username}
			onLongPress={setActionTarget}
			onToggleReaction={(target, emoji) => void toggleReaction(sdk, target, emoji, username)}
			onOpenUser={onOpenUser}
		/>
	);

	return (
		<KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
			<View style={styles.header}>
				<Pressable onPress={onBack}>
					<Text style={styles.link}>{`< ${room.name}`}</Text>
				</Pressable>
				<Text style={styles.title}>Thread</Text>
			</View>
			<FlatList
				style={styles.list}
				data={replies}
				inverted
				keyExtractor={(m) => m._id}
				renderItem={({ item }) => renderMessage(item, false)}
				ListFooterComponent={<View style={styles.parent}>{renderMessage(parent, false)}</View>}
			/>
			<Composer draft={draft} onChangeText={setDraft} onSend={send} editing={!!editing} onCancelEdit={cancelEdit} />
			{actionTarget && (
				<MessageActions
					message={actionTarget}
					username={username}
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
	link: { fontSize: 15, color: '#1d74f5' },
	title: { flex: 1, fontSize: 18, fontWeight: '700' },
	list: { flex: 1 },
	parent: { borderBottomWidth: 1, borderBottomColor: '#e4e7ea', paddingBottom: 8, marginBottom: 8 },
});
