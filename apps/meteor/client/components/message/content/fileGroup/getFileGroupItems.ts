import type { FileAttachmentProps, IMessage } from '@rocket.chat/core-typings';
import { isFileAttachment, isFileAudioAttachment, isFileImageAttachment, isFileVideoAttachment } from '@rocket.chat/core-typings';

export type FileGroupItem = {
	message: IMessage;
	attachmentIndex: number;
	attachment: FileAttachmentProps;
};

export type FileGroupItems = {
	/** Shown as an album; empty when the group is a list of files. */
	images: FileGroupItem[];
	/** Audio and video, which keep their own players. */
	players: FileGroupItem[];
	/** Every other file, shown as a list in the order sent. */
	documents: FileGroupItem[];
};

export const FILE_ROW_LIMIT = 3;

export const getImageId = ({ message, attachment }: FileGroupItem): string | undefined => attachment.fileId ?? message.files?.[0]?._id;

const kindOf = (attachment: FileAttachmentProps, type: IMessage['mediaGroupType']): keyof FileGroupItems => {
	if (type === 'album' && isFileImageAttachment(attachment)) {
		return 'images';
	}
	if (isFileVideoAttachment(attachment) || isFileAudioAttachment(attachment)) {
		return 'players';
	}
	return 'documents';
};

export const getFileGroupItems = (messages: IMessage[], type: IMessage['mediaGroupType']): FileGroupItems =>
	messages
		.flatMap((message) =>
			(message.attachments ?? []).flatMap((attachment, attachmentIndex) =>
				isFileAttachment(attachment) ? [{ message, attachmentIndex, attachment }] : [],
			),
		)
		.reduce<FileGroupItems>(
			(items, item) => {
				items[kindOf(item.attachment, type)].push(item);
				return items;
			},
			{ images: [], players: [], documents: [] },
		);
