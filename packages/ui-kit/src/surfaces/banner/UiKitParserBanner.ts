import * as z from 'zod';

import { ActionsBlockSchema } from '../../blocks/layout/ActionsBlock.js';
import { CalloutBlockSchema } from '../../blocks/layout/CalloutBlock.js';
import { ContextBlockSchema } from '../../blocks/layout/ContextBlock.js';
import { DividerBlockSchema } from '../../blocks/layout/DividerBlock.js';
import { ImageBlockSchema } from '../../blocks/layout/ImageBlock.js';
import { InfoCardBlockSchema } from '../../blocks/layout/InfoCardBlock.js';
import { InputBlockSchema } from '../../blocks/layout/InputBlock.js';
import { PreviewBlockSchema } from '../../blocks/layout/PreviewBlock.js';
import { SectionBlockSchema } from '../../blocks/layout/SectionBlock.js';
import type { RenderableLayoutBlock } from '../../blocks/RenderableLayoutBlock.js';
import { SurfaceRenderer } from '../../rendering/SurfaceRenderer.js';

/** Layout blocks a banner accepts; every banner renderer must allow exactly these. */
export const bannerSurfaceLayoutBlockTypes = [
	'actions',
	'callout',
	'context',
	'divider',
	'image',
	'info_card',
	'input',
	'preview',
	'section',
] as const satisfies readonly RenderableLayoutBlock['type'][];

type BannerSurfaceLayoutBlock = Extract<RenderableLayoutBlock, { type: (typeof bannerSurfaceLayoutBlockTypes)[number] }>;

export abstract class UiKitParserBanner<T> extends SurfaceRenderer<T, BannerSurfaceLayoutBlock> {
	public constructor() {
		super(bannerSurfaceLayoutBlockTypes);
	}
}

export const BannerSurfaceLayoutSchema: z.ZodType<BannerSurfaceLayout> = z.array(
	z.discriminatedUnion('type', [
		PreviewBlockSchema,
		ActionsBlockSchema,
		CalloutBlockSchema,
		ContextBlockSchema,
		DividerBlockSchema,
		ImageBlockSchema,
		InfoCardBlockSchema,
		InputBlockSchema,
		SectionBlockSchema,
	]),
);

export type BannerSurfaceLayout = BannerSurfaceLayoutBlock[];
