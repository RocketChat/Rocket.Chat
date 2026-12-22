import * as z from 'zod';

import { BlockElementSchema, type BlockElement } from './BlockElement.js';
import { RenderableLayoutBlockSchema, type RenderableLayoutBlock } from './RenderableLayoutBlock.js';
import { TextObjectSchema, type TextObject } from './TextObject.js';

export const RenderableBlockSchema: z.ZodType<RenderableBlock> = z.union([
	TextObjectSchema,
	BlockElementSchema,
	RenderableLayoutBlockSchema,
]);

export type RenderableBlock = TextObject | BlockElement | RenderableLayoutBlock;
