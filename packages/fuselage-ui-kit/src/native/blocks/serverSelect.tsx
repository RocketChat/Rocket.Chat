import { useContext } from 'react';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import type * as UiKit from '@rocket.chat/ui-kit';
import { Text, View } from 'react-native';
import { UiKitContext } from '../context';


function SelectPlaceholder({ type, placeholder }: { type: string; placeholder?: string }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const stroke = strokeTokens[theme];
	return (
		<View
			style={{
				borderWidth: 1,
				borderColor: stroke.light,
				borderRadius: 4,
				paddingHorizontal: 12,
				paddingVertical: 8,
				flexDirection: 'row',
				alignItems: 'center',
				minHeight: 36,
				opacity: 0.6,
			}}
		>
			<Text style={{ fontSize: 14, color: font.hint, flex: 1 }}>{placeholder ?? `${type} (requires server)`}</Text>
			<Text style={{ fontSize: 12, color: font.hint }}>▾</Text>
		</View>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function UsersSelectElement({ block }: { block: UiKit.UsersSelectElement }) {
	return <SelectPlaceholder type='Users' placeholder={block.placeholder?.text} />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function MultiUsersSelectElement({ block }: { block: UiKit.MultiUsersSelectElement }) {
	return <SelectPlaceholder type='Users' placeholder={block.placeholder?.text} />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function ChannelsSelectElement({ block }: { block: UiKit.ChannelsSelectElement }) {
	return <SelectPlaceholder type='Channels' placeholder={block.placeholder?.text} />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function MultiChannelsSelectElement({ block }: { block: UiKit.MultiChannelsSelectElement }) {
	return <SelectPlaceholder type='Channels' placeholder={block.placeholder?.text} />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function ConversationsSelectElement({ block }: { block: UiKit.ConversationsSelectElement }) {
	return <SelectPlaceholder type='Conversations' placeholder={block.placeholder?.text} />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function MultiConversationsSelectElement({ block }: { block: UiKit.MultiConversationsSelectElement }) {
	return <SelectPlaceholder type='Conversations' placeholder={block.placeholder?.text} />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function ExternalSelectElement({ block }: { block: UiKit.ExternalSelectElement }) {
	return <SelectPlaceholder type='External' placeholder={block.placeholder?.text} />;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function MultiExternalSelectElement({ block }: { block: UiKit.MultiExternalSelectElement }) {
	return <SelectPlaceholder type='External' placeholder={block.placeholder?.text} />;
}
