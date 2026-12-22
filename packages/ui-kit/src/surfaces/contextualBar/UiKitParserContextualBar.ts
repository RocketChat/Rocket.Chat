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
import { ExperimentalTabNavigationBlockSchema } from '../../blocks/layout/ExperimentalTabNavigationBlock.js';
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

/** Layout blocks a contextual bar accepts; every contextual bar renderer must allow exactly these. */
export const contextualBarSurfaceLayoutBlockTypes = [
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
	'tab_navigation',
	'table',
	'task_card',
	'video',
] as const satisfies readonly RenderableLayoutBlock['type'][];

type ContextualBarSurfaceLayoutBlock = Extract<RenderableLayoutBlock, { type: (typeof contextualBarSurfaceLayoutBlockTypes)[number] }>;

export abstract class UiKitParserContextualBar<OutputElement> extends SurfaceRenderer<OutputElement, ContextualBarSurfaceLayoutBlock> {
	public constructor() {
		super(contextualBarSurfaceLayoutBlockTypes);
	}
}

export const ContextualBarSurfaceLayoutSchema: z.ZodType<ContextualBarSurfaceLayout> = z.array(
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
		ExperimentalTabNavigationBlockSchema,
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

export type ContextualBarSurfaceLayout = ContextualBarSurfaceLayoutBlock[];
