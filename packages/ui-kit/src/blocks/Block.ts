import * as z from 'zod';

import { BlockElementSchema, type BlockElement } from './BlockElement.js';
import { LayoutBlockSchema, type LayoutBlock } from './LayoutBlock.js';
import { TextObjectSchema, type TextObject } from './TextObject.js';

export const BlockSchema: z.ZodType<Block> = z.union([TextObjectSchema, BlockElementSchema, LayoutBlockSchema]);

export type Block = TextObject | BlockElement | LayoutBlock;
