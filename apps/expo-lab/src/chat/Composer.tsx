import { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

import type { ChatMessage } from '../types';
import type { upsert } from './MessageRow';
import { useSDK } from './sdk';

type Options = { rid: string; tmid?: string; onSent: (messages: Parameters<typeof upsert>[1]) => void };

export function useComposer({ rid, tmid, onSent }: Options) {
	const { sdk } = useSDK();
	const [draft, setDraft] = useState('');
	const [editing, setEditing] = useState<ChatMessage>();

	const send = async () => {
		const text = draft.trim();
		if (!text) return;
		setDraft('');
		try {
			if (editing) {
				const { message } = await sdk.rest.post('/v1/chat.update', { roomId: rid, msgId: editing._id, text });
				setEditing(undefined);
				onSent([message]);
				return;
			}
			const { message } = await sdk.rest.post('/v1/chat.sendMessage', { message: { rid, msg: text, ...(tmid && { tmid }) } });
			onSent([message]);
		} catch {
			setDraft(text);
		}
	};

	const startEdit = (message: ChatMessage) => {
		setEditing(message);
		setDraft(message.msg);
	};

	const cancelEdit = () => {
		setEditing(undefined);
		setDraft('');
	};

	const quote = (link: string) => setDraft((current) => `[ ](${link}) ${current}`);

	return { draft, setDraft, editing, send, startEdit, cancelEdit, quote };
}

type Props = {
	draft: string;
	onChangeText: (text: string) => void;
	onSend: () => void;
	onAttach?: () => void;
	editing: boolean;
	onCancelEdit: () => void;
};

export function Composer({ draft, onChangeText, onSend, onAttach, editing, onCancelEdit }: Props) {
	const canSend = draft.trim().length > 0;

	return (
		<View style={styles.wrapper}>
			{editing && (
				<TouchableOpacity onPress={onCancelEdit} style={styles.editingBanner} activeOpacity={0.7}>
					<Text style={styles.editingText}>Editing — tap to cancel</Text>
				</TouchableOpacity>
			)}
			<View style={[styles.frame, editing && styles.frameEditing]}>
				<TextInput
					value={draft}
					onChangeText={onChangeText}
					placeholder='Message'
					placeholderTextColor='#9ea2a8'
					style={styles.input}
					multiline
					returnKeyType='default'
				/>
				<View style={styles.toolbar}>
					<View style={styles.toolbarActions}>
						{onAttach && (
							<TouchableOpacity onPress={onAttach} style={styles.actionButton} activeOpacity={0.6}>
								<Text style={styles.actionIcon}>+</Text>
							</TouchableOpacity>
						)}
					</View>
					<TouchableOpacity
						onPress={onSend}
						style={[styles.sendButton, !canSend && styles.sendDisabled]}
						activeOpacity={0.7}
						disabled={!canSend}
					>
						<Text style={styles.sendIcon}>▶</Text>
					</TouchableOpacity>
				</View>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	wrapper: { paddingHorizontal: 12, paddingBottom: 8, paddingTop: 4, backgroundColor: '#fff' },
	editingBanner: { paddingVertical: 4, paddingHorizontal: 4, marginBottom: 4 },
	editingText: { fontSize: 12, color: '#6c727a' },
	frame: {
		borderWidth: 1,
		borderColor: '#cbced1',
		borderRadius: 4,
		backgroundColor: '#fff',
		overflow: 'hidden',
	},
	frameEditing: {
		backgroundColor: '#fff8e0',
		borderColor: '#ffd21f',
	},
	input: {
		minHeight: 40,
		maxHeight: 160,
		paddingHorizontal: 12,
		paddingTop: 10,
		paddingBottom: 10,
		fontSize: 15,
		color: '#2f343d',
	},
	toolbar: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		backgroundColor: '#f2f3f5',
		paddingHorizontal: 4,
		paddingVertical: 4,
	},
	toolbarActions: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 2,
	},
	actionButton: {
		width: 32,
		height: 32,
		borderRadius: 4,
		alignItems: 'center',
		justifyContent: 'center',
	},
	actionIcon: { fontSize: 20, color: '#6c727a' },
	sendButton: {
		width: 32,
		height: 32,
		borderRadius: 4,
		backgroundColor: '#1d74f5',
		alignItems: 'center',
		justifyContent: 'center',
	},
	sendDisabled: { opacity: 0.3 },
	sendIcon: { fontSize: 14, color: '#fff' },
});
