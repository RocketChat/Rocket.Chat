import * as z from 'zod';

import { MessageAttachmentBaseSchema } from '../MessageAttachmentBase.js';
import type { FileAttachmentProps } from './FileAttachmentProps.js';
import { FilePropSchema } from './FileProp.js';

export const AudioAttachmentPropsSchema = MessageAttachmentBaseSchema.extend({
	audio_url: z.string(),
	audio_type: z.string(),
	audio_size: z.number().optional(),
	file: FilePropSchema.optional(),
});

export type AudioAttachmentProps = z.infer<typeof AudioAttachmentPropsSchema>;

export const isFileAudioAttachment = (attachment: FileAttachmentProps): attachment is AudioAttachmentProps & { type: 'file' } =>
	'audio_url' in attachment;
