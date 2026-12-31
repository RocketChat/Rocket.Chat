import * as z from 'zod';

import { ActionsBlockSchema } from '../../blocks/layout/ActionsBlock.js';
import { CalloutBlockSchema } from '../../blocks/layout/CalloutBlock.js';
import { ContextBlockSchema } from '../../blocks/layout/ContextBlock.js';
import { DividerBlockSchema } from '../../blocks/layout/DividerBlock.js';
import { ImageBlockSchema } from '../../blocks/layout/ImageBlock.js';
import { SectionBlockSchema } from '../../blocks/layout/SectionBlock.js';
import type { RenderableLayoutBlock } from '../../blocks/RenderableLayoutBlock.js';
import { SurfaceRenderer } from '../../rendering/SurfaceRenderer.js';

/** Layout blocks an attachment accepts; every attachment renderer must allow exactly these. */
export const attachmentSurfaceLayoutBlockTypes = [
	'actions',
	'callout',
	'context',
	'divider',
	'image',
	'section',
] as const satisfies readonly RenderableLayoutBlock['type'][];

type AttachmentSurfaceLayoutBlock = Extract<RenderableLayoutBlock, { type: (typeof attachmentSurfaceLayoutBlockTypes)[number] }>;

export abstract class UiKitParserAttachment<T> extends SurfaceRenderer<T, AttachmentSurfaceLayoutBlock> {
	public constructor() {
		super(attachmentSurfaceLayoutBlockTypes);
	}
}

export const AttachmentSurfaceLayoutSchema: z.ZodType<AttachmentSurfaceLayout> = z.array(
	z.discriminatedUnion('type', [
		ActionsBlockSchema,
		CalloutBlockSchema,
		ContextBlockSchema,
		DividerBlockSchema,
		ImageBlockSchema,
		SectionBlockSchema,
	]),
);

export type AttachmentSurfaceLayout = AttachmentSurfaceLayoutBlock[];
