import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { OptionSchema } from '../Option.js';
import { OptionGroupSchema } from '../OptionGroup.js';
import { TextObjectSchema } from '../TextObject.js';

export const MultiStaticSelectElementSchema = z.object({
	type: z.literal('multi_static_select'),
	placeholder: TextObjectSchema,
	options: z.array(OptionSchema).readonly(),
	optionGroups: z.array(OptionGroupSchema).readonly().optional(),
	maxSelectItems: z.number().optional(),
	initialValue: z.array(OptionSchema.shape.value).optional(),
	initialOption: z.array(OptionSchema).optional(),
	focus_on_load: z.boolean().optional(),
	...actionableShape,
});

export type MultiStaticSelectElement = z.infer<typeof MultiStaticSelectElementSchema>;
