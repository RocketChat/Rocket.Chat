import type { MessageAttachment } from '@rocket.chat/core-typings';
import {
	isFileAttachment,
	isFileAudioAttachment,
	isFileImageAttachment,
	isFileVideoAttachment,
	isQuoteAttachment,
} from '@rocket.chat/core-typings';
import {
	AudioPlayer,
	MessageBlock,
	MessageGenericPreview,
	MessageGenericPreviewContent,
	MessageGenericPreviewIcon,
	MessageGenericPreviewTitle,
	VideoPlayer,
} from '@rocket.chat/fuselage';
import { Image, Linking, Pressable, Text, View } from 'react-native';

import type { Session } from '../session';
import { themes, tokens, fontScale } from '../../../../packages/fuselage/src/tamagui.tokens';

// ponytail: light only; dark when theme toggle lands
const palette = themes.light;

const getAuthHeaders = (session?: Session): Record<string, string> | undefined => {
	const creds = session?.sdk.rest.getCredentials();
	return creds ? creds as Record<string, string> : undefined;
};

const resolveUrl = (serverUrl: string | undefined, url: string) => {
	if (url.startsWith('http')) return url;
	return serverUrl ? `${serverUrl}${url}` : url;
};

// ponytail: MessageGenericPreviewTitle's <a href> is web-only;
// Pressable + Linking.openURL until a .native.tsx variant handles it
function NativeLink({ url, children }: { url?: string; children: React.ReactNode }) {
	if (!url) return <>{children}</>;
	return <Pressable onPress={() => Linking.openURL(url)}>{children}</Pressable>;
}

function ImageAttachment({ attachment, serverUrl }: { attachment: MessageAttachment; serverUrl?: string }) {
	const url = resolveUrl(serverUrl, (attachment as { image_url: string }).image_url);
	const dims = (attachment as { image_dimensions?: { width: number; height: number } }).image_dimensions;
	const ratio = dims ? dims.width / dims.height : 16 / 9;
	const width = Math.min(368, dims?.width ?? 368);
	return (
		<MessageBlock>
			{attachment.title ? (
				<Text style={{ ...fontScale.c1, color: palette['rcx-font-secondary-info'], marginBottom: 2 }}>
					{attachment.title}
				</Text>
			) : null}
			<View style={{ width, borderRadius: tokens.radius.medium, overflow: 'hidden' }}>
				<Image source={{ uri: url }} style={{ width, height: width / ratio }} resizeMode='cover' />
			</View>
		</MessageBlock>
	);
}

function VideoAttachment({ attachment, serverUrl, session }: { attachment: MessageAttachment; serverUrl?: string; session?: Session }) {
	const url = resolveUrl(serverUrl, (attachment as { video_url: string }).video_url);
	return (
		<MessageBlock>
			<VideoPlayer src={url} headers={getAuthHeaders(session)} />
		</MessageBlock>
	);
}

function AudioAttachment({ attachment, serverUrl, session }: { attachment: MessageAttachment; serverUrl?: string; session?: Session }) {
	const url = resolveUrl(serverUrl, (attachment as { audio_url: string }).audio_url);
	return (
		<MessageBlock>
			<AudioPlayer src={url} headers={getAuthHeaders(session)} />
		</MessageBlock>
	);
}

function GenericFileAttachment({ attachment, serverUrl }: { attachment: MessageAttachment; serverUrl?: string }) {
	const link = (attachment as { title_link?: string }).title_link;
	const url = link ? resolveUrl(serverUrl, link) : undefined;
	const ext = attachment.title?.split('.').pop()?.toUpperCase() || 'File';
	return (
		<MessageBlock fixedWidth>
			<MessageGenericPreview>
				<MessageGenericPreviewContent thumb={<MessageGenericPreviewIcon name='attachment-file' type={ext} />}>
					<NativeLink url={url}>
						<MessageGenericPreviewTitle externalUrl={url}>{attachment.title || 'File'}</MessageGenericPreviewTitle>
					</NativeLink>
				</MessageGenericPreviewContent>
			</MessageGenericPreview>
		</MessageBlock>
	);
}

function QuoteAttachment({ attachment }: { attachment: MessageAttachment }) {
	const quote = attachment as { author_name?: string; text?: string };
	return (
		<View
			style={{
				borderWidth: 1,
				borderColor: palette['rcx-stroke-extra-light'],
				borderLeftWidth: 2,
				borderLeftColor: palette['rcx-stroke-light'],
				borderRadius: tokens.radius.medium,
				backgroundColor: palette['rcx-surface-tint'],
				padding: tokens.space.x16,
			}}
		>
			{quote.author_name ? (
				<Text style={{ ...fontScale.c2, color: palette['rcx-font-default'], marginBottom: 4 }}>{quote.author_name}</Text>
			) : null}
			{quote.text ? <Text style={{ ...fontScale.p2, color: palette['rcx-font-default'] }}>{quote.text}</Text> : null}
		</View>
	);
}

function AttachmentItem({ attachment, serverUrl, session }: { attachment: MessageAttachment; serverUrl?: string; session?: Session }) {
	if (isQuoteAttachment(attachment)) {
		return <QuoteAttachment attachment={attachment} />;
	}
	if (isFileAttachment(attachment)) {
		if (isFileImageAttachment(attachment)) {
			return <ImageAttachment attachment={attachment} serverUrl={serverUrl} />;
		}
		if (isFileAudioAttachment(attachment)) {
			return <AudioAttachment attachment={attachment} serverUrl={serverUrl} session={session} />;
		}
		if (isFileVideoAttachment(attachment)) {
			return <VideoAttachment attachment={attachment} serverUrl={serverUrl} session={session} />;
		}
		return <GenericFileAttachment attachment={attachment} serverUrl={serverUrl} />;
	}
	if ('image_url' in attachment) {
		return <ImageAttachment attachment={attachment} serverUrl={serverUrl} />;
	}
	if (attachment.title) {
		return <GenericFileAttachment attachment={attachment} serverUrl={serverUrl} />;
	}
	return null;
}

export function MessageAttachments({ attachments, serverUrl, session }: { attachments: MessageAttachment[]; serverUrl?: string; session?: Session }) {
	if (!attachments.length) return null;
	return (
		<View style={{ gap: tokens.space.x4 }}>
			{attachments.map((att, i) => (
				<AttachmentItem key={i} attachment={att} serverUrl={serverUrl} session={session} />
			))}
		</View>
	);
}
