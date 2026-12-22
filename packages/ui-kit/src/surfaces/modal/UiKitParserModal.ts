import * as z from 'zod';

import { ActionsBlockSchema } from '../../blocks/layout/ActionsBlock.js';
import { AlertBlockSchema } from '../../blocks/layout/AlertBlock.js';
import { CalloutBlockSchema } from '../../blocks/layout/CalloutBlock.js';
import { CardBlockSchema } from '../../blocks/layout/CardBlock.js';
import { ContainerBlockSchema } from '../../blocks/layout/ContainerBlock.js';
import { ContextBlockSchema } from '../../blocks/layout/ContextBlock.js';
import { DataTableBlockSchema } from '../../blocks/layout/DataTableBlock.js';
import { DataVisualizationBlockSchema } from '../../blocks/layout/DataVisualizationBlock.js';
import { DividerBlockSchema } from '../../blocks/layout/DividerBlock.js';
import { HeaderBlockSchema } from '../../blocks/layout/HeaderBlock.js';
import { ImageBlockSchema } from '../../blocks/layout/ImageBlock.js';
import { InputBlockSchema } from '../../blocks/layout/InputBlock.js';
import { LayoutGridBlockSchema } from '../../blocks/layout/LayoutGridBlock.js';
import { MarkdownBlockSchema } from '../../blocks/layout/MarkdownBlock.js';
import { PlanBlockSchema } from '../../blocks/layout/PlanBlock.js';
import { PreviewBlockSchema } from '../../blocks/layout/PreviewBlock.js';
import { RichTextBlockSchema } from '../../blocks/layout/RichTextBlock.js';
import { SectionBlockSchema } from '../../blocks/layout/SectionBlock.js';
import { TableBlockSchema } from '../../blocks/layout/TableBlock.js';
import { TaskCardBlockSchema } from '../../blocks/layout/TaskCardBlock.js';
import { VideoBlockSchema } from '../../blocks/layout/VideoBlock.js';
import type { RenderableLayoutBlock } from '../../blocks/RenderableLayoutBlock.js';
import { SurfaceRenderer } from '../../rendering/SurfaceRenderer.js';

/** Layout blocks a modal accepts; every modal renderer must allow exactly these. */
export const modalSurfaceLayoutBlockTypes = [
	'actions',
	'alert',
	'callout',
	'card',
	'container',
	'context',
	'data_table',
	'data_visualization',
	'divider',
	'header',
	'image',
	'input',
	'layout',
	'markdown',
	'plan',
	'preview',
	'rich_text',
	'section',
	'table',
	'task_card',
	'video',
] as const satisfies readonly RenderableLayoutBlock['type'][];

type ModalSurfaceLayoutBlock = Extract<RenderableLayoutBlock, { type: (typeof modalSurfaceLayoutBlockTypes)[number] }>;

export abstract class UiKitParserModal<OutputElement> extends SurfaceRenderer<OutputElement, ModalSurfaceLayoutBlock> {
	public constructor() {
		super(modalSurfaceLayoutBlockTypes);
	}
}

export const ModalSurfaceLayoutSchema: z.ZodType<ModalSurfaceLayout> = z.array(
	z.discriminatedUnion('type', [
		ActionsBlockSchema,
		AlertBlockSchema,
		CalloutBlockSchema,
		CardBlockSchema,
		ContainerBlockSchema,
		ContextBlockSchema,
		DataTableBlockSchema,
		DataVisualizationBlockSchema,
		DividerBlockSchema,
		HeaderBlockSchema,
		ImageBlockSchema,
		InputBlockSchema,
		LayoutGridBlockSchema,
		MarkdownBlockSchema,
		PlanBlockSchema,
		PreviewBlockSchema,
		RichTextBlockSchema,
		SectionBlockSchema,
		TableBlockSchema,
		TaskCardBlockSchema,
		VideoBlockSchema,
	]),
);

export type ModalSurfaceLayout = ModalSurfaceLayoutBlock[];
