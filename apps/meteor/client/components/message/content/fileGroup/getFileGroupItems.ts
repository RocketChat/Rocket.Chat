import type { FileAttachmentProps, IMessage } from '@rocket.chat/core-typings';
import { isFileAttachment, isFileImageAttachment, isFileVideoAttachment } from '@rocket.chat/core-typings';

export type FileGroupItem = {
	message: IMessage;
	attachmentIndex: number;
	attachment: FileAttachmentProps;
};

export type FileGroupItems = {
	media: FileGroupItem[];
	files: FileGroupItem[];
};

export const MOSAIC_TILE_LIMIT = 4;

export const FILE_ROW_LIMIT = 3;

const isMediaAttachment = (attachment: FileAttachmentProps): boolean =>
	isFileImageAttachment(attachment) || isFileVideoAttachment(attachment);

export const getFileGroupItems = (messages: IMessage[]): FileGroupItems =>
	messages
		.flatMap((message) =>
			(message.attachments ?? []).flatMap((attachment, attachmentIndex) =>
				isFileAttachment(attachment) ? [{ message, attachmentIndex, attachment }] : [],
			),
		)
		.reduce<FileGroupItems>(
			(items, item) => {
				(isMediaAttachment(item.attachment) ? items.media : items.files).push(item);
				return items;
			},
			{ media: [], files: [] },
		);
