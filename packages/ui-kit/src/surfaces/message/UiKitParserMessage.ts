import * as z from 'zod';

import { ActionsBlockSchema } from '../../blocks/layout/ActionsBlock.js';
import { AlertBlockSchema } from '../../blocks/layout/AlertBlock.js';
import { CalloutBlockSchema } from '../../blocks/layout/CalloutBlock.js';
import { CardBlockSchema } from '../../blocks/layout/CardBlock.js';
import { CarouselBlockSchema } from '../../blocks/layout/CarouselBlock.js';
import { ContainerBlockSchema } from '../../blocks/layout/ContainerBlock.js';
import { ContextActionsBlockSchema } from '../../blocks/layout/ContextActionsBlock.js';
import { ContextBlockSchema } from '../../blocks/layout/ContextBlock.js';
import { DataTableBlockSchema } from '../../blocks/layout/DataTableBlock.js';
import { DataVisualizationBlockSchema } from '../../blocks/layout/DataVisualizationBlock.js';
import { DividerBlockSchema } from '../../blocks/layout/DividerBlock.js';
import { FileBlockSchema } from '../../blocks/layout/FileBlock.js';
import { HeaderBlockSchema } from '../../blocks/layout/HeaderBlock.js';
import { ImageBlockSchema } from '../../blocks/layout/ImageBlock.js';
import { InfoCardBlockSchema } from '../../blocks/layout/InfoCardBlock.js';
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
import { VideoConferenceBlockSchema } from '../../blocks/layout/VideoConferenceBlock.js';
import type { RenderableLayoutBlock } from '../../blocks/RenderableLayoutBlock.js';
import { SurfaceRenderer } from '../../rendering/SurfaceRenderer.js';

/** Layout blocks a message accepts; every message renderer must allow exactly these. */
export const messageSurfaceLayoutBlockTypes = [
	'actions',
	'alert',
	'callout',
	'card',
	'carousel',
	'container',
	'context',
	'context_actions',
	'data_table',
	'data_visualization',
	'divider',
	'file',
	'header',
	'image',
	'info_card',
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
	'video_conf',
] as const satisfies readonly RenderableLayoutBlock['type'][];

type MessageSurfaceLayoutBlock = Extract<RenderableLayoutBlock, { type: (typeof messageSurfaceLayoutBlockTypes)[number] }>;

export abstract class UiKitParserMessage<OutputElement> extends SurfaceRenderer<OutputElement, MessageSurfaceLayoutBlock> {
	public constructor() {
		super(messageSurfaceLayoutBlockTypes);
	}
}

export const MessageSurfaceLayoutSchema: z.ZodType<MessageSurfaceLayout> = z.array(
	z.discriminatedUnion('type', [
		PreviewBlockSchema,
		ActionsBlockSchema,
		AlertBlockSchema,
		CalloutBlockSchema,
		CardBlockSchema,
		CarouselBlockSchema,
		ContainerBlockSchema,
		ContextActionsBlockSchema,
		ContextBlockSchema,
		DataTableBlockSchema,
		DataVisualizationBlockSchema,
		DividerBlockSchema,
		FileBlockSchema,
		HeaderBlockSchema,
		ImageBlockSchema,
		InfoCardBlockSchema,
		InputBlockSchema,
		LayoutGridBlockSchema,
		MarkdownBlockSchema,
		PlanBlockSchema,
		RichTextBlockSchema,
		SectionBlockSchema,
		TableBlockSchema,
		TaskCardBlockSchema,
		VideoBlockSchema,
		VideoConferenceBlockSchema,
	]),
);

export type MessageSurfaceLayout = MessageSurfaceLayoutBlock[];
