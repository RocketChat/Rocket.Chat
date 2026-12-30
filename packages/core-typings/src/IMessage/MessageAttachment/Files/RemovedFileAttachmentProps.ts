import * as z from 'zod';

import { MessageAttachmentBaseSchema, type MessageAttachmentBase } from '../MessageAttachmentBase.js';
import { FilePropSchema } from './FileProp.js';

export const RemovedFileAttachmentPropsSchema = MessageAttachmentBaseSchema.extend({
	type: z.literal('removed-file'),
	/* If fileId is missing, then every file in the message has been removed */
	fileId: FilePropSchema.shape._id.optional(),
});

export type RemovedFileAttachmentProps = z.infer<typeof RemovedFileAttachmentPropsSchema>;

export const isRemovedFileAttachment = (attachment: MessageAttachmentBase): attachment is RemovedFileAttachmentProps =>
	'type' in attachment && attachment.type === 'removed-file';
