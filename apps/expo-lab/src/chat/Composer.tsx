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
				<TouchableOpacity onPress={onCancelEdit} activeOpacity={0.7}>
					<Text style={styles.editing}>Editing message — tap to cancel</Text>
				</TouchableOpacity>
			)}
			<View style={styles.composer}>
				{onAttach && (
					<TouchableOpacity onPress={onAttach} style={styles.attach} activeOpacity={0.7}>
						<Text style={styles.attachText}>+</Text>
					</TouchableOpacity>
				)}
				<TextInput
					value={draft}
					onChangeText={onChangeText}
					placeholder='Message'
					style={styles.input}
					multiline
					returnKeyType='default'
				/>
				<TouchableOpacity
					onPress={onSend}
					style={[styles.sendButton, !canSend && styles.sendDisabled]}
					activeOpacity={0.7}
					disabled={!canSend}
				>
					<Text style={styles.sendText}>{editing ? 'Save' : 'Send'}</Text>
				</TouchableOpacity>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	wrapper: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#e4e7ea', backgroundColor: '#fff' },
	editing: { fontSize: 12, color: '#6c727a', paddingHorizontal: 16, paddingTop: 8 },
	composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
	attach: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e4e7ea' },
	attachText: { fontSize: 22, color: '#2f343d' },
	input: { flex: 1, minHeight: 36, maxHeight: 120, borderWidth: 1, borderColor: '#cbced1', borderRadius: 20, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, fontSize: 16 },
	sendButton: { height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: '#1d74f5', alignItems: 'center', justifyContent: 'center' },
	sendDisabled: { opacity: 0.4 },
	sendText: { color: '#fff', fontSize: 15, fontWeight: '600' },
});
