import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';
import { PlainTextSchema, type PlainText } from '../text/PlainText.js';
import { TextObjectSchema, type TextObject } from '../TextObject.js';
import { ActionsBlockSchema, type ActionsBlock } from './ActionsBlock.js';
import { CardImageSchema, type CardImage } from './CardBlock.js';
import { ContextBlockSchema, type ContextBlock } from './ContextBlock.js';
import { DividerBlockSchema, type DividerBlock } from './DividerBlock.js';
import { FileBlockSchema, type FileBlock } from './FileBlock.js';
import { HeaderBlockSchema, type HeaderBlock } from './HeaderBlock.js';
import { ImageBlockSchema, type ImageBlock } from './ImageBlock.js';
import { InputBlockSchema, type InputBlock } from './InputBlock.js';
import { LayoutGridBlockSchema, type LayoutGridBlock } from './LayoutGridBlock.js';
import { RichTextBlockSchema, type RichTextBlock } from './RichTextBlock.js';
import { SectionBlockSchema, type SectionBlock } from './SectionBlock.js';
import { TableBlockSchema, type TableBlock } from './TableBlock.js';
import { VideoBlockSchema, type VideoBlock } from './VideoBlock.js';

/** The block types a container accepts as children. */
export const containerChildBlockTypes = [
	'actions',
	'context',
	'divider',
	'file',
	'header',
	'image',
	'input',
	'layout',
	'rich_text',
	'section',
	'table',
	'video',
] as const;

const ContainerLeafChildBlockSchema = z.discriminatedUnion('type', [
	ActionsBlockSchema,
	ContextBlockSchema,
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

/** A titled frame around up to 10 blocks, optionally collapsible. One of `title` and `rich_text_title` is required. */
export type ContainerBlock = {
	type: 'container';
	/** At most 150 characters. */
	title?: PlainText;
	/** Wins over `title` when both are given. */
	rich_text_title?: RichTextBlock;
	/** At most 150 characters. */
	subtitle?: TextObject;
	/** From 1 to 10 blocks. */
	child_blocks: readonly ContainerChildBlock[];
	/** Defaults to `standard`; `full` fills the available space. */
	width?: 'narrow' | 'standard' | 'wide' | 'full';
	/** A small image beside the title and subtitle. */
	icon?: CardImage;
	/** Lets the reader hide everything but the header. Defaults to false. */
	is_collapsible?: boolean;
	/** Starts collapsed; only applies when `is_collapsible` is true. */
	default_collapsed?: boolean;
	/** Draws a line under the header; only applies when `is_collapsible` is not true. */
	has_header_divider?: boolean;
	appId?: string;
	blockId?: string;
};

export type ContainerChildBlock =
	| ActionsBlock
	| ContextBlock
	| DividerBlock
	| FileBlock
	| HeaderBlock
	| ImageBlock
	| InputBlock
	| LayoutGridBlock
	| RichTextBlock
	| SectionBlock
	| TableBlock
	| VideoBlock;

export const ContainerBlockSchema = z
	.object({
		type: z.literal('container'),
		title: PlainTextSchema.optional().describe('At most 150 characters.'),
		rich_text_title: RichTextBlockSchema.optional().describe('Wins over `title` when both are given.'),
		subtitle: TextObjectSchema.optional().describe('At most 150 characters.'),
		get child_blocks(): z.ZodReadonly<z.ZodArray<z.ZodType<ContainerChildBlock>>> {
			return z
				.array(z.union([LayoutGridBlockSchema, ContainerLeafChildBlockSchema]))
				.readonly()
				.describe('From 1 to 10 blocks.');
		},
		width: z.enum(['narrow', 'standard', 'wide', 'full']).optional().describe('Defaults to `standard`; `full` fills the available space.'),
		icon: CardImageSchema.optional().describe('A small image beside the title and subtitle.'),
		is_collapsible: z.boolean().optional().describe('Lets the reader hide everything but the header. Defaults to false.'),
		default_collapsed: z.boolean().optional().describe('Starts collapsed; only applies when `is_collapsible` is true.'),
		has_header_divider: z.boolean().optional().describe('Draws a line under the header; only applies when `is_collapsible` is not true.'),
		...layoutBlockishShape,
	})
	.describe(
		'A titled frame around up to 10 blocks, optionally collapsible. One of `title` and `rich_text_title` is required.',
	) satisfies z.ZodType<ContainerBlock>;
