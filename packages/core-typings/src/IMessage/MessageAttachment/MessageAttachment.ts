import * as z from 'zod';

import { FileAttachmentPropsSchema, type FileAttachmentProps } from './Files/FileAttachmentProps.js';
import { FilePropSchema } from './Files/FileProp.js';
import { RemovedFileAttachmentPropsSchema, type RemovedFileAttachmentProps } from './Files/RemovedFileAttachmentProps.js';
import { MessageAttachmentActionSchema, type MessageAttachmentAction } from './MessageAttachmentAction.js';
import { MessageAttachmentDefaultSchema, type MessageAttachmentDefault } from './MessageAttachmentDefault.js';
import { MessageQuoteAttachmentSchema, type MessageQuoteAttachment } from './MessageQuoteAttachment.js';

export type MessageAttachment =
	| MessageAttachmentAction
	| MessageAttachmentDefault
	| FileAttachmentProps
	| MessageQuoteAttachment
	| RemovedFileAttachmentProps;

export const MessageAttachmentSchema: z.ZodType<MessageAttachment> = z.union([
	MessageAttachmentActionSchema,
	MessageAttachmentDefaultSchema,
	...FileAttachmentPropsSchema.options,
	MessageQuoteAttachmentSchema,
	RemovedFileAttachmentPropsSchema,
]);

export const FilesAndAttachmentsSchema = z.object({
	files: z.array(FilePropSchema),
	attachments: z.array(MessageAttachmentSchema),
});

export type FilesAndAttachments = z.infer<typeof FilesAndAttachmentsSchema>;
