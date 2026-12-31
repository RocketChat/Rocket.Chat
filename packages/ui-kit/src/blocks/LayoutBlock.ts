import * as z from 'zod';

import { ActionsBlockSchema, type ActionsBlock } from './layout/ActionsBlock.js';
import { AlertBlockSchema, type AlertBlock } from './layout/AlertBlock.js';
import { CalloutBlockSchema, type CalloutBlock } from './layout/CalloutBlock.js';
import { CardBlockSchema, type CardBlock } from './layout/CardBlock.js';
import { CarouselBlockSchema, type CarouselBlock } from './layout/CarouselBlock.js';
import { ConditionalBlockSchema, type ConditionalBlock } from './layout/ConditionalBlock.js';
import { ContainerBlockSchema, type ContainerBlock } from './layout/ContainerBlock.js';
import { ContextActionsBlockSchema, type ContextActionsBlock } from './layout/ContextActionsBlock.js';
import { ContextBlockSchema, type ContextBlock } from './layout/ContextBlock.js';
import { DataTableBlockSchema, type DataTableBlock } from './layout/DataTableBlock.js';
import { DataVisualizationBlockSchema, type DataVisualizationBlock } from './layout/DataVisualizationBlock.js';
import { DividerBlockSchema, type DividerBlock } from './layout/DividerBlock.js';
import { ExperimentalTabNavigationBlockSchema, type ExperimentalTabNavigationBlock } from './layout/ExperimentalTabNavigationBlock.js';
import { FileBlockSchema, type FileBlock } from './layout/FileBlock.js';
import { HeaderBlockSchema, type HeaderBlock } from './layout/HeaderBlock.js';
import { ImageBlockSchema, type ImageBlock } from './layout/ImageBlock.js';
import { InfoCardBlockSchema, type InfoCardBlock } from './layout/InfoCardBlock.js';
import { InputBlockSchema, type InputBlock } from './layout/InputBlock.js';
import { LayoutGridBlockSchema, type LayoutGridBlock } from './layout/LayoutGridBlock.js';
import { MarkdownBlockSchema, type MarkdownBlock } from './layout/MarkdownBlock.js';
import { PlanBlockSchema, type PlanBlock } from './layout/PlanBlock.js';
import { PreviewBlockSchema, type PreviewBlock } from './layout/PreviewBlock.js';
import { RichTextBlockSchema, type RichTextBlock } from './layout/RichTextBlock.js';
import { SectionBlockSchema, type SectionBlock } from './layout/SectionBlock.js';
import { TableBlockSchema, type TableBlock } from './layout/TableBlock.js';
import { TaskCardBlockSchema, type TaskCardBlock } from './layout/TaskCardBlock.js';
import { VideoBlockSchema, type VideoBlock } from './layout/VideoBlock.js';
import { VideoConferenceBlockSchema, type VideoConferenceBlock } from './layout/VideoConferenceBlock.js';

export const LayoutBlockSchema: z.ZodType<LayoutBlock> = z.discriminatedUnion('type', [
	PreviewBlockSchema,
	RichTextBlockSchema,
	ActionsBlockSchema,
	ContextBlockSchema,
	DividerBlockSchema,
	HeaderBlockSchema,
	ImageBlockSchema,
	InputBlockSchema,
	MarkdownBlockSchema,
	SectionBlockSchema,
	ContextActionsBlockSchema,
	VideoBlockSchema,
	TableBlockSchema,
	VideoConferenceBlockSchema,
	CalloutBlockSchema,
	ExperimentalTabNavigationBlockSchema,
	InfoCardBlockSchema,
	FileBlockSchema,
	TaskCardBlockSchema,
	PlanBlockSchema,
	AlertBlockSchema,
	CardBlockSchema,
	CarouselBlockSchema,
	DataTableBlockSchema,
	DataVisualizationBlockSchema,
	ContainerBlockSchema,
	LayoutGridBlockSchema,
	ConditionalBlockSchema,
]);

export type LayoutBlock =
	| PreviewBlock
	| RichTextBlock
	| ActionsBlock
	| ContextBlock
	| DividerBlock
	| HeaderBlock
	| ImageBlock
	| InputBlock
	| MarkdownBlock
	| SectionBlock
	| ContextActionsBlock
	| VideoBlock
	| TableBlock
	| VideoConferenceBlock
	| CalloutBlock
	| ExperimentalTabNavigationBlock
	| InfoCardBlock
	| FileBlock
	| TaskCardBlock
	| PlanBlock
	| AlertBlock
	| CardBlock
	| CarouselBlock
	| DataTableBlock
	| DataVisualizationBlock
	| ContainerBlock
	| LayoutGridBlock
	| ConditionalBlock;
