import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';
import { ActionsBlockSchema, type ActionsBlock } from './ActionsBlock.js';
import { AlertBlockSchema, type AlertBlock } from './AlertBlock.js';
import { CardBlockSchema, type CardBlock } from './CardBlock.js';
import { CarouselBlockSchema, type CarouselBlock } from './CarouselBlock.js';
import { ContainerBlockSchema, type ContainerBlock } from './ContainerBlock.js';
import { ContextBlockSchema, type ContextBlock } from './ContextBlock.js';
import { DataTableBlockSchema, type DataTableBlock } from './DataTableBlock.js';
import { DataVisualizationBlockSchema, type DataVisualizationBlock } from './DataVisualizationBlock.js';
import { DividerBlockSchema, type DividerBlock } from './DividerBlock.js';
import { FileBlockSchema, type FileBlock } from './FileBlock.js';
import { HeaderBlockSchema, type HeaderBlock } from './HeaderBlock.js';
import { ImageBlockSchema, type ImageBlock } from './ImageBlock.js';
import { InputBlockSchema, type InputBlock } from './InputBlock.js';
import { RichTextBlockSchema, type RichTextBlock } from './RichTextBlock.js';
import { SectionBlockSchema, type SectionBlock } from './SectionBlock.js';
import { TableBlockSchema, type TableBlock } from './TableBlock.js';
import { VideoBlockSchema, type VideoBlock } from './VideoBlock.js';

/** The block types a layout accepts in its items. */
export const layoutItemBlockTypes = [
	'actions',
	'alert',
	'card',
	'carousel',
	'container',
	'context',
	'data_table',
	'data_visualization',
	'divider',
	'file',
	'header',
	'image',
	'input',
	'rich_text',
	'section',
	'table',
	'video',
] as const;

const LayoutItemLeafBlockSchema = z.discriminatedUnion('type', [
	ActionsBlockSchema,
	AlertBlockSchema,
	CardBlockSchema,
	CarouselBlockSchema,
	ContextBlockSchema,
	DataTableBlockSchema,
	DataVisualizationBlockSchema,
	DividerBlockSchema,
	FileBlockSchema,
	HeaderBlockSchema,
	ImageBlockSchema,
	InputBlockSchema,
	RichTextBlockSchema,
	SectionBlockSchema,
	TableBlockSchema,
	VideoBlockSchema,
]);

/** The blocks an app supplies for clients that cannot draw a layout. */
export const LayoutFallbackBlockSchema = z.discriminatedUnion('type', [
	ContextBlockSchema,
	DividerBlockSchema,
	HeaderBlockSchema,
	ImageBlockSchema,
	RichTextBlockSchema,
	SectionBlockSchema,
	TableBlockSchema,
	VideoBlockSchema,
]);

export type LayoutFallbackBlock = z.infer<typeof LayoutFallbackBlockSchema>;

export type LayoutItemBlock =
	| ActionsBlock
	| AlertBlock
	| CardBlock
	| CarouselBlock
	| ContainerBlock
	| ContextBlock
	| DataTableBlock
	| DataVisualizationBlock
	| DividerBlock
	| FileBlock
	| HeaderBlock
	| ImageBlock
	| InputBlock
	| RichTextBlock
	| SectionBlock
	| TableBlock
	| VideoBlock;

/** One block in a row; `width` weighs its share of the row as narrow 1, standard 2 and wide 3. */
export type LayoutItem = {
	block: LayoutItemBlock;
	/** Defaults to `standard`. */
	width?: 'narrow' | 'standard' | 'wide';
	/** Omit to let the content fill the cell. `start` and `end` follow the text direction. */
	horizontal_alignment?: 'start' | 'center' | 'end';
};

/** From 1 to 3 items side by side; they wrap when the row is too narrow. */
export type LayoutRow = {
	items: readonly LayoutItem[];
};

/** Arranges blocks in 1 to 5 rows of up to 3 items. It is purely visual and adds no grid semantics. */
export type LayoutGridBlock = {
	type: 'layout';
	/** At most 150 characters. Only drawn when `is_label_visible` is true. */
	label: string;
	/** Draws the label as bold text above the rows. Defaults to false. */
	is_label_visible?: boolean;
	/** From 1 to 5 rows. */
	rows: readonly LayoutRow[];
	/** Defaults to `none`; `rows` adds an outer border and lines between rows, `outer` the border only. */
	grid_lines?: 'none' | 'rows' | 'outer';
	/** Drawn by clients that do not support layout blocks, in place of the layout. */
	fallback?: readonly LayoutFallbackBlock[];
	appId?: string;
	blockId?: string;
};

export const LayoutItemSchema = z.object({
	get block(): z.ZodType<LayoutItemBlock> {
		return z.union([ContainerBlockSchema, LayoutItemLeafBlockSchema]);
	},
	width: z.enum(['narrow', 'standard', 'wide']).optional(),
	horizontal_alignment: z.enum(['start', 'center', 'end']).optional(),
}) satisfies z.ZodType<LayoutItem>;

export const LayoutRowSchema = z.object({
	items: z.array(LayoutItemSchema).readonly(),
}) satisfies z.ZodType<LayoutRow>;

export const LayoutGridBlockSchema = z.object({
	type: z.literal('layout'),
	label: z.string(),
	is_label_visible: z.boolean().optional(),
	rows: z.array(LayoutRowSchema).readonly(),
	grid_lines: z.enum(['none', 'rows', 'outer']).optional(),
	fallback: z.array(LayoutFallbackBlockSchema).readonly().optional(),
	...layoutBlockishShape,
}) satisfies z.ZodType<LayoutGridBlock>;
