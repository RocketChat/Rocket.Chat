import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';
import { TextObjectSchema } from '../TextObject.js';
import { ContextBlockSchema } from './ContextBlock.js';

const ImageSchema = z.object({
	url: z.string(),
	dimensions: z
		.object({
			width: z.number(),
			height: z.number(),
		})
		.optional(),
});

export const PreviewBlockBaseSchema = z.object({
	type: z.literal('preview'),
	title: z.array(TextObjectSchema),
	description: z.array(TextObjectSchema),
	footer: ContextBlockSchema.optional(),
	...layoutBlockishShape,
});

export type PreviewBlockBase = z.infer<typeof PreviewBlockBaseSchema>;

export const PreviewBlockWithThumbSchema = PreviewBlockBaseSchema.extend({
	thumb: ImageSchema,
});

export type PreviewBlockWithThumb = z.infer<typeof PreviewBlockWithThumbSchema>;

export const PreviewBlockWithPreviewSchema = PreviewBlockBaseSchema.extend({
	preview: ImageSchema,
	externalUrl: z.string().optional(),
	oembedUrl: z.string().optional(),
	thumb: z.undefined(),
});

export type PreviewBlockWithPreview = z.infer<typeof PreviewBlockWithPreviewSchema>;

export const PreviewBlockSchema = PreviewBlockBaseSchema.extend({
	thumb: ImageSchema.optional(),
	preview: ImageSchema.optional(),
	externalUrl: z.string().optional(),
	oembedUrl: z.string().optional(),
});

export type PreviewBlock = z.infer<typeof PreviewBlockSchema>;

export const isPreviewBlockWithThumb = (previewBlock: PreviewBlock): previewBlock is PreviewBlockWithThumb => 'thumb' in previewBlock;

export const isPreviewBlockWithPreview = (previewBlock: PreviewBlock): previewBlock is PreviewBlockWithPreview =>
	'externalUrl' in previewBlock || 'oembedUrl' in previewBlock;
