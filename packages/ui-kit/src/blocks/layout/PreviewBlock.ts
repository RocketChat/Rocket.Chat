import * as z from 'zod';

import { keyMayBeMissing } from '../../keyMayBeMissing.js';
import { layoutBlockishShape } from '../LayoutBlockish.js';
import { TextObjectSchema } from '../TextObject.js';
import { ContextBlockSchema } from './ContextBlock.js';

export const ImageSchema = z.object({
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

export type PreviewBlockWithPreview = PreviewBlockBase & {
	preview: z.infer<typeof ImageSchema>;
	externalUrl?: string;
	oembedUrl?: string;
	thumb: undefined;
};

export const PreviewBlockWithPreviewSchema = PreviewBlockBaseSchema.extend({
	preview: ImageSchema,
	externalUrl: z.string().optional(),
	oembedUrl: z.string().optional(),
	thumb: keyMayBeMissing(z.undefined()),
}) satisfies z.ZodType<PreviewBlockWithPreview>;

export type PreviewBlock = PreviewBlockBase | PreviewBlockWithThumb | PreviewBlockWithPreview;

/**
 * A block with `preview`, `externalUrl` or `oembedUrl` is a `PreviewBlockWithPreview`; any other is checked as a
 * `PreviewBlockBase`, which every variant extends.
 */
export const PreviewBlockSchema = PreviewBlockBaseSchema.extend({
	thumb: z.unknown().optional(),
	preview: ImageSchema.optional(),
	externalUrl: z.string().optional(),
	oembedUrl: z.string().optional(),
}).superRefine((block, ctx) => {
	if (block.preview === undefined && block.externalUrl === undefined && block.oembedUrl === undefined) {
		return;
	}
	if (block.preview === undefined) {
		ctx.addIssue({ code: 'invalid_type', expected: 'object', input: block.preview, path: ['preview'] });
	}
	if (block.thumb !== undefined) {
		ctx.addIssue({ code: 'invalid_type', expected: 'undefined', input: block.thumb, path: ['thumb'] });
	}
}) satisfies z.ZodType<PreviewBlock>;

export const isPreviewBlockWithThumb = (previewBlock: PreviewBlock): previewBlock is PreviewBlockWithThumb => 'thumb' in previewBlock;

export const isPreviewBlockWithPreview = (previewBlock: PreviewBlock): previewBlock is PreviewBlockWithPreview =>
	'externalUrl' in previewBlock || 'oembedUrl' in previewBlock;
