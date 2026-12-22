import * as z from 'zod';

import type { LayoutBlock } from './LayoutBlock.js';
import { layoutBlockishShape } from './LayoutBlockish.js';

const LayoutBlockishSchema = z.object(layoutBlockishShape);

it('should have the same shape of `LayoutBlockish`', () => {
	expect<Expect<Required<LayoutBlock> extends Required<z.infer<typeof LayoutBlockishSchema>> ? true : false>>(true).toBeTruthy();
});
