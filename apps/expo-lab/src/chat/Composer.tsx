import { Button } from '@rocket.chat/fuselage';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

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
	return (
		<View>
			{editing && (
				<Pressable onPress={onCancelEdit}>
					<Text style={styles.editing}>Editing message - tap to cancel</Text>
				</Pressable>
			)}
			<View style={styles.composer}>
				{onAttach && (
					<Pressable onPress={onAttach} style={styles.attach}>
						<Text style={styles.attachText}>+</Text>
					</Pressable>
				)}
				<TextInput value={draft} onChangeText={onChangeText} placeholder='Message' style={styles.input} multiline />
				<Button variant='primary' disabled={!draft.trim()} onPress={onSend}>
					{editing ? 'Save' : 'Send'}
				</Button>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	editing: { fontSize: 12, color: '#6c727a', paddingTop: 4 },
	composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingVertical: 8 },
	attach: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e4e7ea' },
	attachText: { fontSize: 22, color: '#2f343d' },
	input: { flex: 1, maxHeight: 120, borderWidth: 1, borderColor: '#cbced1', borderRadius: 4, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15 },
});
