import { Message, MessageContainer, MessageHeader, MessageLeftContainer, MessageName, MessageTimestamp } from '@rocket.chat/fuselage';
import { UiKitMessage as WebUiKitMessage } from '@rocket.chat/fuselage-ui-kit';
import type { Block } from '@rocket.chat/ui-kit';
import type { ComponentType } from 'react';

import { AppAvatar } from './AppAvatar';
import { Cell } from './GalleryContent';
import { mockAvatar } from './mockData';
import { samplePayloads } from './uikit/payloads';

// Metro resolves the native twin, whose props differ from the web typings tsc sees
const UiKitMessage = WebUiKitMessage as unknown as ComponentType<{ blocks: readonly Block[]; onAction?: (action: unknown) => void }>;

export function UiKitContent() {
	return (
		<Cell name='Messages — UiKit' column bleed>
			{samplePayloads.map(({ name, blocks }) => (
				<Message key={name}>
					<MessageLeftContainer>
						<AppAvatar url={mockAvatar('apps.bot')} />
					</MessageLeftContainer>
					<MessageContainer>
						<MessageHeader>
							<MessageName>Apps Bot</MessageName>
							<MessageTimestamp>12:36</MessageTimestamp>
						</MessageHeader>
						<UiKitMessage blocks={blocks} onAction={(a) => console.log('uikit action', a)} />
					</MessageContainer>
				</Message>
			))}
		</Cell>
	);
}
