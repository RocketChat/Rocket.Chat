import * as z from 'zod';

import { MessageAttachmentBaseSchema, type MessageAttachmentBase } from '../MessageAttachmentBase';
import { AudioAttachmentPropsSchema } from './AudioAttachmentProps';
import { FilePropSchema } from './FileProp';
import { ImageAttachmentPropsSchema } from './ImageAttachmentProps';
import { VideoAttachmentPropsSchema } from './VideoAttachmentProps';

const CommonFilePropsSchema = z.object({
	type: z.literal('file'),
	fileId: FilePropSchema.shape._id.optional(),
});

export const FileAttachmentPropsSchema = z.union([
	VideoAttachmentPropsSchema.extend(CommonFilePropsSchema.shape),
	ImageAttachmentPropsSchema.extend(CommonFilePropsSchema.shape),
	AudioAttachmentPropsSchema.extend(CommonFilePropsSchema.shape),
	z.strictObject({ ...MessageAttachmentBaseSchema.shape, ...CommonFilePropsSchema.shape }),
]);

export type FileAttachmentProps = z.infer<typeof FileAttachmentPropsSchema>;

export const isFileAttachment = (attachment: MessageAttachmentBase): attachment is FileAttachmentProps =>
	'type' in attachment && (attachment as Record<string, unknown>).type === 'file';
