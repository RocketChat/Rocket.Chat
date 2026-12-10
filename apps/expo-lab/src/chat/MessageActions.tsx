import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ChatMessage } from '../types';
import { EMOJI } from './emoji';
import { useSDK, type ChatSDK } from './sdk';

export const toggleReaction = (sdk: ChatSDK, message: ChatMessage, emoji: string, username?: string) => {
	const reacted = !!username && !!message.reactions?.[emoji]?.usernames.includes(username);
	return sdk.rest.post('/v1/chat.react', { messageId: message._id, reaction: emoji, shouldReact: !reacted }).catch(() => undefined);
};

type PillsProps = { reactions: ChatMessage['reactions']; username?: string; onToggle: (emoji: string) => void };

export function ReactionPills({ reactions, username, onToggle }: PillsProps) {
	const entries = Object.entries(reactions ?? {});
	if (!entries.length) return null;

	return (
		<View style={styles.pills}>
			{entries.map(([emoji, { usernames }]) => (
				<Pressable key={emoji} onPress={() => onToggle(emoji)} style={[styles.pill, !!username && usernames.includes(username) && styles.pillActive]}>
					<Text style={styles.pillText}>{`${EMOJI[emoji] ?? emoji} ${usernames.length}`}</Text>
				</Pressable>
			))}
		</View>
	);
}

type Props = {
	message: ChatMessage;
	username?: string;
	onClose: () => void;
	onReplyInThread?: () => void;
	onQuote: () => void;
	onEdit: () => void;
};

export function MessageActions({ message, username, onClose, onReplyInThread, onQuote, onEdit }: Props) {
	const { sdk } = useSDK();
	const deleteMessage = useEndpoint('POST', '/v1/chat.delete');
	const [picking, setPicking] = useState(false);
	const mine = !!username && message.u.username === username;

	const run = (action: () => void) => () => {
		onClose();
		action();
	};

	const confirmDelete = () =>
		Alert.alert('Delete message?', undefined, [
			{ text: 'Cancel', style: 'cancel' },
			{
				text: 'Delete',
				style: 'destructive',
				onPress: () => void deleteMessage({ roomId: message.rid, msgId: message._id }).catch(() => undefined),
			},
		]);

	return (
		<Modal transparent animationType='slide' onRequestClose={onClose}>
			<Pressable style={styles.backdrop} onPress={onClose}>
				<Pressable style={styles.sheet}>
					{picking ? (
						<View style={styles.grid}>
							{Object.entries(EMOJI).map(([shortcode, glyph]) => (
								<Pressable key={shortcode} style={styles.cell} onPress={run(() => void toggleReaction(sdk, message, shortcode, username))}>
									<Text style={styles.glyph}>{glyph}</Text>
								</Pressable>
							))}
						</View>
					) : (
						<>
							{onReplyInThread && <Action label='Reply in thread' onPress={run(onReplyInThread)} />}
							<Action label='React' onPress={() => setPicking(true)} />
							<Action label='Quote' onPress={run(onQuote)} />
							{mine && <Action label='Edit' onPress={run(onEdit)} />}
							{mine && <Action label='Delete' destructive onPress={run(confirmDelete)} />}
						</>
					)}
					<Action label='Cancel' onPress={onClose} />
				</Pressable>
			</Pressable>
		</Modal>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- private row of the sheet above
function Action({ label, onPress, destructive }: { label: string; onPress: () => void; destructive?: boolean }) {
	return (
		<Pressable onPress={onPress} style={styles.action}>
			<Text style={[styles.actionText, destructive && styles.destructive]}>{label}</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingVertical: 4 },
	pill: { borderWidth: 1, borderColor: '#cbced1', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2 },
	pillActive: { borderColor: '#1d74f5', backgroundColor: '#e8f1ff' },
	pillText: { fontSize: 13 },
	backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
	sheet: { backgroundColor: '#fff', borderTopLeftRadius: 12, borderTopRightRadius: 12, padding: 16, paddingBottom: 32 },
	action: { paddingVertical: 14 },
	actionText: { fontSize: 16 },
	destructive: { color: '#f5455c' },
	grid: { flexDirection: 'row', flexWrap: 'wrap' },
	cell: { width: '20%', alignItems: 'center', paddingVertical: 10 },
	glyph: { fontSize: 28 },
});
