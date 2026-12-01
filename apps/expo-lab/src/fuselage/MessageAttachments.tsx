import { type MessageAttachment, isFileAttachment, isFileAudioAttachment, isFileImageAttachment, isFileVideoAttachment, isQuoteAttachment } from '@rocket.chat/core-typings';
import { Image, Linking, Text, View } from 'react-native';

const resolveUrl = (serverUrl: string | undefined, url: string) => {
	if (url.startsWith('http')) return url;
	return serverUrl ? `${serverUrl}${url}` : url;
};

function ImageAttachment({ attachment, serverUrl }: { attachment: MessageAttachment; serverUrl?: string }) {
	const url = resolveUrl(serverUrl, (attachment as { image_url: string }).image_url);
	const dims = (attachment as { image_dimensions?: { width: number; height: number } }).image_dimensions;
	const ratio = dims ? dims.width / dims.height : 16 / 9;
	const width = 260;
	return (
		<View style={{ marginTop: 4 }}>
			{attachment.title ? <Text style={{ fontSize: 13, color: '#6c757d', marginBottom: 2 }}>{attachment.title}</Text> : null}
			<Image source={{ uri: url }} style={{ width, height: width / ratio, borderRadius: 4 }} resizeMode='cover' />
		</View>
	);
}

function VideoAttachment({ attachment, serverUrl }: { attachment: MessageAttachment; serverUrl?: string }) {
	const url = resolveUrl(serverUrl, (attachment as { video_url: string }).video_url);
	return (
		<View style={{ marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
			<Text style={{ fontSize: 18 }}>▶</Text>
			<Text style={{ fontSize: 13, color: '#1d74f5' }} onPress={() => Linking.openURL(url)}>
				{attachment.title || 'Video'}
			</Text>
		</View>
	);
}

function QuoteAttachment({ attachment }: { attachment: MessageAttachment }) {
	const quote = attachment as { author_name?: string; text?: string };
	return (
		<View style={{ marginTop: 4, borderLeftWidth: 2, borderLeftColor: '#e0e0e0', paddingLeft: 8 }}>
			{quote.author_name ? <Text style={{ fontSize: 12, fontWeight: '700', color: '#6c757d' }}>{quote.author_name}</Text> : null}
			{quote.text ? <Text style={{ fontSize: 13 }}>{quote.text}</Text> : null}
		</View>
	);
}

function AudioAttachment({ attachment, serverUrl }: { attachment: MessageAttachment; serverUrl?: string }) {
	const url = resolveUrl(serverUrl, (attachment as { audio_url: string }).audio_url);
	return (
		<View style={{ marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
			<Text style={{ fontSize: 18 }}>🔊</Text>
			<Text style={{ fontSize: 13, color: '#1d74f5' }} onPress={() => Linking.openURL(url)}>
				{attachment.title || 'Audio'}
			</Text>
		</View>
	);
}

function GenericFileAttachment({ attachment, serverUrl }: { attachment: MessageAttachment; serverUrl?: string }) {
	const link = (attachment as { title_link?: string }).title_link;
	const url = link ? resolveUrl(serverUrl, link) : undefined;
	return (
		<View style={{ marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
			<Text style={{ fontSize: 16 }}>📎</Text>
			<Text style={{ fontSize: 13, color: url ? '#1d74f5' : '#333' }} onPress={url ? () => Linking.openURL(url) : undefined}>
				{attachment.title || 'File'}
			</Text>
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
		<View>
			{attachments.map((att, i) => (
				<AttachmentItem key={i} attachment={att} serverUrl={serverUrl} />
			))}
		</View>
	);
}
