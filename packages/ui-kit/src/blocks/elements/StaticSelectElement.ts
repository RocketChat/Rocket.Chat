import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { OptionSchema } from '../Option.js';
import { OptionGroupSchema } from '../OptionGroup.js';
import { TextObjectSchema } from '../TextObject.js';

export const StaticSelectElementSchema = z.object({
	type: z.literal('static_select'),
	placeholder: TextObjectSchema,
	options: z.array(OptionSchema).readonly(),
	optionGroups: z.array(OptionGroupSchema).readonly().optional(),
	initialOption: OptionSchema.optional(),
	initialValue: OptionSchema.shape.value.optional(),
	focus_on_load: z.boolean().optional(),
	...actionableShape,
});

export type StaticSelectElement = z.infer<typeof StaticSelectElementSchema>;
