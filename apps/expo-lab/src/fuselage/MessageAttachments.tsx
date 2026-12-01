import type { MessageAttachment } from '@rocket.chat/core-typings';
import {
	isFileAttachment,
	isFileAudioAttachment,
	isFileImageAttachment,
	isFileVideoAttachment,
	isQuoteAttachment,
} from '@rocket.chat/core-typings';
import { Icon, MessageBlock } from '@rocket.chat/fuselage';
import { Image, Linking, Pressable, Text, View } from 'react-native';

import { themes, tokens, fontScale } from '../../../../packages/fuselage/src/tamagui.tokens';

// ponytail: light only; dark when theme toggle lands
const palette = themes.light;

const resolveUrl = (serverUrl: string | undefined, url: string) => {
	if (url.startsWith('http')) return url;
	return serverUrl ? `${serverUrl}${url}` : url;
};

function AttachmentLink({ url, label }: { url: string; label: string }) {
	return (
		<Pressable onPress={() => Linking.openURL(url)} style={{ flex: 1 }}>
			<Text style={{ ...fontScale.p2, color: palette['rcx-font-info'] }} numberOfLines={1}>
				{label}
			</Text>
		</Pressable>
	);
}

// ponytail: Box and MessageGenericPreview* throw on RN (DOM host element);
// structure uses View/Text + tokens, same as the Tamagui frames Fuselage ships
const previewCard = {
	flexDirection: 'row' as const,
	alignItems: 'center' as const,
	gap: tokens.space.x8,
	padding: tokens.space.x12,
	backgroundColor: palette['rcx-surface-tint'],
	borderRadius: tokens.radius.medium,
	borderWidth: 1,
	borderColor: palette['rcx-stroke-extra-light'],
};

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

function VideoAttachment({ attachment, serverUrl }: { attachment: MessageAttachment; serverUrl?: string }) {
	const url = resolveUrl(serverUrl, (attachment as { video_url: string }).video_url);
	return (
		<MessageBlock fixedWidth>
			<View style={previewCard}>
				<Icon name='play' size='x20' />
				<AttachmentLink url={url} label={attachment.title || 'Video'} />
			</View>
		</MessageBlock>
	);
}

function AudioAttachment({ attachment, serverUrl }: { attachment: MessageAttachment; serverUrl?: string }) {
	const url = resolveUrl(serverUrl, (attachment as { audio_url: string }).audio_url);
	return (
		<MessageBlock>
			<View style={{ ...previewCard, padding: tokens.space.x8 }}>
				<Icon name='headphone' size='x20' />
				<AttachmentLink url={url} label={attachment.title || 'Audio'} />
			</View>
		</MessageBlock>
	);
}

function GenericFileAttachment({ attachment, serverUrl }: { attachment: MessageAttachment; serverUrl?: string }) {
	const link = (attachment as { title_link?: string }).title_link;
	const url = link ? resolveUrl(serverUrl, link) : undefined;
	return (
		<MessageBlock fixedWidth>
			<View style={previewCard}>
				<Icon name='attachment-file' size='x20' />
				{url ? (
					<AttachmentLink url={url} label={attachment.title || 'File'} />
				) : (
					<Text style={{ ...fontScale.p2, color: palette['rcx-font-default'], flex: 1 }} numberOfLines={1}>
						{attachment.title || 'File'}
					</Text>
				)}
			</View>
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

function AttachmentItem({ attachment, serverUrl }: { attachment: MessageAttachment; serverUrl?: string }) {
	if (isQuoteAttachment(attachment)) {
		return <QuoteAttachment attachment={attachment} />;
	}
	if (isFileAttachment(attachment)) {
		if (isFileImageAttachment(attachment)) {
			return <ImageAttachment attachment={attachment} serverUrl={serverUrl} />;
		}
		if (isFileAudioAttachment(attachment)) {
			return <AudioAttachment attachment={attachment} serverUrl={serverUrl} />;
		}
		if (isFileVideoAttachment(attachment)) {
			return <VideoAttachment attachment={attachment} serverUrl={serverUrl} />;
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

export function MessageAttachments({ attachments, serverUrl }: { attachments: MessageAttachment[]; serverUrl?: string }) {
	if (!attachments.length) return null;
	return (
		<View style={{ gap: tokens.space.x4 }}>
			{attachments.map((att, i) => (
				<AttachmentItem key={i} attachment={att} serverUrl={serverUrl} />
			))}
		</View>
	);
}
