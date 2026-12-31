import * as z from 'zod';

import { ButtonElementSchema } from '../elements/ButtonElement.js';
import { ChannelsSelectElementSchema } from '../elements/ChannelsSelectElement.js';
import { CheckboxElementSchema } from '../elements/CheckboxElement.js';
import { ConversationsSelectElementSchema } from '../elements/ConversationsSelectElement.js';
import { DatePickerElementSchema } from '../elements/DatePickerElement.js';
import { ExternalSelectElementSchema } from '../elements/ExternalSelectElement.js';
import { ImageElementSchema } from '../elements/ImageElement.js';
import { MultiChannelsSelectElementSchema } from '../elements/MultiChannelsSelectElement.js';
import { MultiConversationsSelectElementSchema } from '../elements/MultiConversationsSelectElement.js';
import { MultiExternalSelectElementSchema } from '../elements/MultiExternalSelectElement.js';
import { MultiStaticSelectElementSchema } from '../elements/MultiStaticSelectElement.js';
import { MultiUsersSelectElementSchema } from '../elements/MultiUsersSelectElement.js';
import { OverflowElementSchema } from '../elements/OverflowElement.js';
import { RadioButtonElementSchema } from '../elements/RadioButtonElement.js';
import { StaticSelectElementSchema } from '../elements/StaticSelectElement.js';
import { TimePickerElementSchema } from '../elements/TimePickerElement.js';
import { UsersSelectElementSchema } from '../elements/UsersSelectElement.js';
import { layoutBlockishShape } from '../LayoutBlockish.js';
import { TextObjectSchema } from '../TextObject.js';

export const SectionBlockSchema = z.object({
	type: z.literal('section'),
	text: TextObjectSchema.optional(),
	fields: z.array(TextObjectSchema).readonly().optional(),
	accessory: z
		.discriminatedUnion('type', [
			ButtonElementSchema,
			ChannelsSelectElementSchema,
			CheckboxElementSchema,
			ConversationsSelectElementSchema,
			DatePickerElementSchema,
			ExternalSelectElementSchema,
			ImageElementSchema,
			MultiChannelsSelectElementSchema,
			MultiConversationsSelectElementSchema,
			MultiExternalSelectElementSchema,
			MultiStaticSelectElementSchema,
			MultiUsersSelectElementSchema,
			OverflowElementSchema,
			RadioButtonElementSchema,
			StaticSelectElementSchema,
			TimePickerElementSchema,
			UsersSelectElementSchema,
		])
		.optional(),
	...layoutBlockishShape,
});

export type SectionBlock = z.infer<typeof SectionBlockSchema>;
