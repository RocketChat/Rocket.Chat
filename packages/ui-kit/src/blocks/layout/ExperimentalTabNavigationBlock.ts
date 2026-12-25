import * as z from 'zod';

import { ExperimentalTabElementSchema } from '../elements/ExperimentalTabElement.js';
import { layoutBlockishShape } from '../LayoutBlockish.js';

export const ExperimentalTabNavigationBlockSchema = z.object({
	type: z.literal('tab_navigation'),
	tabs: z.array(ExperimentalTabElementSchema).readonly(),
	...layoutBlockishShape,
});

export type ExperimentalTabNavigationBlock = z.infer<typeof ExperimentalTabNavigationBlockSchema>;
