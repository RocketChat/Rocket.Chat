import * as z from 'zod';

import { MessageAttachmentBaseSchema } from '../MessageAttachmentBase.js';
import type { FileAttachmentProps } from './FileAttachmentProps.js';
import { FilePropSchema } from './FileProp.js';

export const ImageAttachmentPropsSchema = MessageAttachmentBaseSchema.extend({
	image_dimensions: z
		.object({
			width: z.number(),
			height: z.number(),
		})
		.optional(),
	image_preview: z.string().optional(),
	image_url: z.string(),
	image_type: z.string().optional(),
	image_size: z.number().optional(),
	/** Accessibility alternative text for the image. Kept separate from `description` so it is not rendered as a visible caption. */
	image_alt: z
		.string()
		.optional()
		.describe('Accessibility alternative text for the image. Kept separate from `description` so it is not rendered as a visible caption.'),
	file: FilePropSchema.optional(),
});

export type ImageAttachmentProps = z.infer<typeof ImageAttachmentPropsSchema>;

export const isFileImageAttachment = (attachment: FileAttachmentProps): attachment is ImageAttachmentProps & { type: 'file' } =>
	'image_url' in attachment;
