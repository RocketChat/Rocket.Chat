import type { ConditionalBlock } from './layout/ConditionalBlock.js';
import type { LayoutBlock } from './LayoutBlock.js';

export type RenderableLayoutBlock = Exclude<LayoutBlock, ConditionalBlock>;
