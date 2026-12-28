import { Button } from '@rocket.chat/fuselage';
import { useEndpoint } from '@rocket.chat/ui-contexts';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { ChatMessage } from '../types';
import type { upsert } from './MessageRow';
import { useTheme } from './theme';

type Options = { rid: string; tmid?: string; onSent: (messages: Parameters<typeof upsert>[1]) => void };

export function useComposer({ rid, tmid, onSent }: Options) {
	const sendMessage = useEndpoint('POST', '/v1/chat.sendMessage');
	const updateMessage = useEndpoint('POST', '/v1/chat.update');
	const [draft, setDraft] = useState('');
	const [editing, setEditing] = useState<ChatMessage>();

	const send = async () => {
		const text = draft.trim();
		if (!text) return;
		setDraft('');
		try {
			if (editing) {
				const { message } = await updateMessage({ roomId: rid, msgId: editing._id, text });
				setEditing(undefined);
				onSent([message]);
				return;
			}
			const { message } = await sendMessage({ message: { rid, msg: text, ...(tmid && { tmid }) } });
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
	const theme = useTheme();
	const canSend = draft.trim().length > 0;

	return (
		<View style={[styles.wrapper, { backgroundColor: theme.surface.light }]}>
			{editing && (
				<Pressable onPress={onCancelEdit} style={styles.editingBanner}>
					<Text style={[styles.editingText, { color: theme.font.secondaryInfo }]}>Editing — tap to cancel</Text>
				</Pressable>
			)}
			<View
				style={[
					styles.frame,
					{ borderColor: theme.stroke.light, backgroundColor: theme.surface.light },
					editing && { backgroundColor: theme.status['warning-2'], borderColor: theme.colors.y500 },
				]}
			>
				<TextInput
					value={draft}
					onChangeText={onChangeText}
					placeholder='Message'
					placeholderTextColor={theme.font.disabled}
					style={[styles.input, { color: theme.font.default }]}
					multiline
					returnKeyType='default'
				/>
				<View style={[styles.toolbar, { backgroundColor: theme.surface.hover }]}>
					<View style={styles.toolbarActions}>
						{onAttach && <Button icon='plus' square size='small' onPress={onAttach} />}
						<Button icon='emoji' square size='small' disabled />
						<Button icon='bold' square size='small' disabled />
					</View>
					<Button variant='primary' icon='send' square size='small' onPress={onSend} disabled={!canSend} />
				</View>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	wrapper: { paddingHorizontal: 12, paddingBottom: 8, paddingTop: 4 },
	editingBanner: { paddingVertical: 4, paddingHorizontal: 4, marginBottom: 4 },
	editingText: { fontSize: 12 },
	frame: {
		borderWidth: 1,
		borderRadius: 4,
		overflow: 'hidden',
	},
	input: {
		minHeight: 40,
		maxHeight: 160,
		paddingHorizontal: 12,
		paddingTop: 10,
		paddingBottom: 10,
		fontSize: 15,
	},
	toolbar: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		paddingHorizontal: 4,
		paddingVertical: 4,
	},
	toolbarActions: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 2,
	},
});
