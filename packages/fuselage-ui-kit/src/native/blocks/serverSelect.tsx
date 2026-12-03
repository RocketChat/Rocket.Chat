import { Text, View } from 'react-native';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import * as UiKit from '@rocket.chat/ui-kit';

const font = fontTokens.light;
const stroke = strokeTokens.light;

function SelectPlaceholder({ type, placeholder }: { type: string; placeholder?: string }) {
	return (
		<View style={{ borderWidth: 1, borderColor: stroke.light, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', minHeight: 36, opacity: 0.6 }}>
			<Text style={{ fontSize: 14, color: font.hint, flex: 1 }}>{placeholder ?? `${type} (requires server)`}</Text>
			<Text style={{ fontSize: 12, color: font.hint }}>▾</Text>
		</View>
	);
}

export function UsersSelectElement({ block }: { block: UiKit.UsersSelectElement }) {
	return <SelectPlaceholder type='Users' placeholder={block.placeholder?.text} />;
}

export function MultiUsersSelectElement({ block }: { block: UiKit.MultiUsersSelectElement }) {
	return <SelectPlaceholder type='Users' placeholder={block.placeholder?.text} />;
}

export function ChannelsSelectElement({ block }: { block: UiKit.ChannelsSelectElement }) {
	return <SelectPlaceholder type='Channels' placeholder={block.placeholder?.text} />;
}

export function MultiChannelsSelectElement({ block }: { block: UiKit.MultiChannelsSelectElement }) {
	return <SelectPlaceholder type='Channels' placeholder={block.placeholder?.text} />;
}

export function ConversationsSelectElement({ block }: { block: UiKit.ConversationsSelectElement }) {
	return <SelectPlaceholder type='Conversations' placeholder={block.placeholder?.text} />;
}

export function MultiConversationsSelectElement({ block }: { block: UiKit.MultiConversationsSelectElement }) {
	return <SelectPlaceholder type='Conversations' placeholder={block.placeholder?.text} />;
}

export function ExternalSelectElement({ block }: { block: UiKit.ExternalSelectElement }) {
	return <SelectPlaceholder type='External' placeholder={block.placeholder?.text} />;
}

export function MultiExternalSelectElement({ block }: { block: UiKit.MultiExternalSelectElement }) {
	return <SelectPlaceholder type='External' placeholder={block.placeholder?.text} />;
}
