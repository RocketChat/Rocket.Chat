import * as z from 'zod';

import { ConditionsSchema } from '../../rendering/Conditions.js';
import { layoutBlockishShape } from '../LayoutBlockish.js';
import { RenderableLayoutBlockSchema } from '../RenderableLayoutBlock.js';

export const ConditionalBlockSchema = z.object({
	type: z.literal('conditional'),
	when: z.object({ engine: z.array(ConditionsSchema.shape.engine.unwrap()).readonly().optional() }).optional(),
	get render() {
		return z.array(RenderableLayoutBlockSchema).readonly();
	},
	...layoutBlockishShape,
});

export type ConditionalBlock = z.infer<typeof ConditionalBlockSchema>;
