import * as z from 'zod';

import { MessageAttachmentBaseSchema } from '../MessageAttachmentBase.js';
import type { FileAttachmentProps } from './FileAttachmentProps.js';
import { FilePropSchema } from './FileProp.js';

export const VideoAttachmentPropsSchema = MessageAttachmentBaseSchema.extend({
	video_url: z.string(),
	video_type: z.string(),
	video_size: z.number().optional(),
	file: FilePropSchema.optional(),
});

export type VideoAttachmentProps = z.infer<typeof VideoAttachmentPropsSchema>;

export const isFileVideoAttachment = (attachment: FileAttachmentProps): attachment is VideoAttachmentProps & { type: 'file' } =>
	'video_url' in attachment;
