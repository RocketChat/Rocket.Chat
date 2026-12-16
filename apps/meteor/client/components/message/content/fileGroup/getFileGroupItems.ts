import type { FileAttachmentProps, IMessage } from '@rocket.chat/core-typings';
import { isFileAttachment, isFileAudioAttachment, isFileImageAttachment, isFileVideoAttachment } from '@rocket.chat/core-typings';

export type FileGroupItem = {
	message: IMessage;
	attachmentIndex: number;
	attachment: FileAttachmentProps;
};

export type FileGroupItems = {
	/** Shown as an album. */
	images: FileGroupItem[];
	/** Audio and video, which keep their own players. */
	players: FileGroupItem[];
	/** Every other file, shown as a list. */
	documents: FileGroupItem[];
};

export const FILE_ROW_LIMIT = 3;

const kindOf = (attachment: FileAttachmentProps): keyof FileGroupItems => {
	if (isFileImageAttachment(attachment)) {
		return 'images';
	}
	if (isFileVideoAttachment(attachment) || isFileAudioAttachment(attachment)) {
		return 'players';
	}
	return 'documents';
};

export const getFileGroupItems = (messages: IMessage[]): FileGroupItems =>
	messages
		.flatMap((message) =>
			(message.attachments ?? []).flatMap((attachment, attachmentIndex) =>
				isFileAttachment(attachment) ? [{ message, attachmentIndex, attachment }] : [],
			),
		)
		.reduce<FileGroupItems>(
			(items, item) => {
				items[kindOf(item.attachment)].push(item);
				return items;
			},
			{ images: [], players: [], documents: [] },
		);
