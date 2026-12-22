import { useEndpoint, useUser, useUserId } from '@rocket.chat/ui-contexts';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ChatMessage } from '../types';
import { EMOJI } from './emoji';
import { useTheme } from './theme';

export function useToggleReaction() {
	const user = useUser();
	const username = user?.username;
	const react = useEndpoint('POST', '/v1/chat.react');
	return useCallback(
		(message: ChatMessage, emoji: string) => {
			const reacted = !!username && !!message.reactions?.[emoji]?.usernames.includes(username);
			return react({ messageId: message._id, reaction: emoji, shouldReact: !reacted }).catch(() => undefined);
		},
		[react, username],
	);
}

type PillsProps = { reactions: ChatMessage['reactions']; onToggle: (emoji: string) => void };

export function ReactionPills({ reactions, onToggle }: PillsProps) {
	const theme = useTheme();
	const user = useUser();
	const username = user?.username;
	const entries = Object.entries(reactions ?? {});
	if (!entries.length) return null;

	return (
		<View style={styles.pills}>
			{entries.map(([emoji, { usernames }]) => (
				<Pressable
					key={emoji}
					onPress={() => onToggle(emoji)}
					style={[
						styles.pill,
						{ borderColor: theme.stroke.light },
						!!username &&
							usernames.includes(username) && { borderColor: theme.button.backgroundPrimaryDefault, backgroundColor: theme.status.info },
					]}
				>
					<Text style={[styles.pillText, { color: theme.font.default }]}>{`${EMOJI[emoji] ?? emoji} ${usernames.length}`}</Text>
				</Pressable>
			))}
		</View>
	);
}

type Props = {
	message: ChatMessage;
	onClose: () => void;
	onReplyInThread?: () => void;
	onQuote: () => void;
	onEdit: () => void;
};

export function MessageActions({ message, onClose, onReplyInThread, onQuote, onEdit }: Props) {
	const theme = useTheme();
	const uid = useUserId();
	const toggleReaction = useToggleReaction();
	const deleteMessage = useEndpoint('POST', '/v1/chat.delete');
	const pinMessage = useEndpoint('POST', '/v1/chat.pinMessage');
	const unpinMessage = useEndpoint('POST', '/v1/chat.unPinMessage');
	const starMessage = useEndpoint('POST', '/v1/chat.starMessage');
	const unstarMessage = useEndpoint('POST', '/v1/chat.unStarMessage');
	const [picking, setPicking] = useState(false);
	const mine = !!uid && message.u._id === uid;
	const pinned = !!message.pinned;
	const starred = !!uid && !!message.starred?.some((s) => s._id === uid);

	const run = (action: () => void) => () => {
		onClose();
		action();
	};

	const handleReact = (emoji: string) => {
		onClose();
		void toggleReaction(message, emoji);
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
			<Pressable style={[styles.backdrop, { backgroundColor: theme.surface.overlay }]} onPress={onClose}>
				<Pressable style={[styles.sheet, { backgroundColor: theme.surface.light }]}>
					{picking ? (
						<View style={styles.grid}>
							{Object.entries(EMOJI).map(([shortcode, glyph]) => (
								<Pressable key={shortcode} style={styles.cell} onPress={() => handleReact(shortcode)}>
									<Text style={[styles.glyph, { color: theme.font.default }]}>{glyph}</Text>
								</Pressable>
							))}
						</View>
					) : (
						<>
							{onReplyInThread && <Action label='Reply in thread' onPress={run(onReplyInThread)} />}
							<Action label='React' onPress={() => setPicking(true)} />
							<Action label='Quote' onPress={run(onQuote)} />
							{message.msg ? <Action label='Copy' onPress={run(() => void Clipboard.setStringAsync(message.msg))} /> : null}
							<Action
								label={pinned ? 'Unpin' : 'Pin'}
								onPress={run(() => void (pinned ? unpinMessage : pinMessage)({ messageId: message._id }).catch(() => undefined))}
							/>
							<Action
								label={starred ? 'Unstar' : 'Star'}
								onPress={run(() => void (starred ? unstarMessage : starMessage)({ messageId: message._id }).catch(() => undefined))}
							/>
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
	const theme = useTheme();
	return (
		<Pressable onPress={onPress} style={styles.action}>
			<Text style={[styles.actionText, { color: destructive ? theme.colors.r400 : theme.font.default }]}>{label}</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingVertical: 4 },
	pill: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2 },
	pillText: { fontSize: 13 },
	backdrop: { flex: 1, justifyContent: 'flex-end' },
	sheet: { borderTopLeftRadius: 12, borderTopRightRadius: 12, padding: 16, paddingBottom: 32 },
	action: { paddingVertical: 14 },
	actionText: { fontSize: 16 },
	grid: { flexDirection: 'row', flexWrap: 'wrap' },
	cell: { width: '20%', alignItems: 'center', paddingVertical: 10 },
	glyph: { fontSize: 28 },
});
