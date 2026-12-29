import type { FileAttachmentProps, MessageAttachmentBase } from '@rocket.chat/core-typings';
import type { TranslationKey } from '@rocket.chat/ui-contexts';

/** A file no URL can serve, such as one its encryption engine has to download, verify and decrypt. */
export type DeferredFile = {
	/** Changes when the file does, so a refreshed message keeps its open file. It may hold the file's key: never render it. */
	key: string;
	kind: 'image' | 'audio' | 'video' | 'file';
	type: string;
	open: () => Promise<Blob>;
};

export type OpenedFile = Pick<DeferredFile, 'kind' | 'type'> & { url: string; dimensions?: { width: number; height: number } };

export type DeferredFileAttachment = MessageAttachmentBase & {
	type: 'file';
	deferred: DeferredFile | { unavailable: TranslationKey };
};

export const isDeferredFileAttachment = (attachment: MessageAttachmentBase): attachment is DeferredFileAttachment =>
	'deferred' in attachment && typeof attachment.deferred === 'object' && attachment.deferred !== null;

/** The attachment as any other file, once its content has a URL. */
export const toOpenedAttachment = (
	{ deferred: _, ...attachment }: DeferredFileAttachment,
	{ kind, type, url, dimensions }: OpenedFile,
): FileAttachmentProps => {
	const { title, size } = attachment;
	const opened = { ...attachment, title_link: url, title_link_download: true };
	switch (kind) {
		case 'image':
			return { ...opened, image_url: url, image_type: type, image_size: size, image_alt: title, image_dimensions: dimensions };
		case 'audio':
			return { ...opened, audio_url: url, audio_type: type, audio_size: size };
		case 'video':
			return { ...opened, video_url: url, video_type: type, video_size: size };
		default:
			return opened;
	}
};
