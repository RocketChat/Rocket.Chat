import * as z from 'zod';

import { FileAttachmentPropsSchema, type FileAttachmentProps } from './Files/FileAttachmentProps';
import { FilePropSchema } from './Files/FileProp';
import { RemovedFileAttachmentPropsSchema, type RemovedFileAttachmentProps } from './Files/RemovedFileAttachmentProps';
import { MessageAttachmentActionSchema, type MessageAttachmentAction } from './MessageAttachmentAction';
import { MessageAttachmentDefaultSchema, type MessageAttachmentDefault } from './MessageAttachmentDefault';
import { MessageQuoteAttachmentSchema, type MessageQuoteAttachment } from './MessageQuoteAttachment';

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
