import * as z from 'zod';

import { ButtonElementSchema } from '../elements/ButtonElement.js';
import { ChannelsSelectElementSchema } from '../elements/ChannelsSelectElement.js';
import { CheckboxElementSchema } from '../elements/CheckboxElement.js';
import { ConversationsSelectElementSchema } from '../elements/ConversationsSelectElement.js';
import { DatePickerElementSchema } from '../elements/DatePickerElement.js';
import { DateTimePickerElementSchema } from '../elements/DateTimePickerElement.js';
import { ExternalSelectElementSchema } from '../elements/ExternalSelectElement.js';
import { LinearScaleElementSchema } from '../elements/LinearScaleElement.js';
import { MultiChannelsSelectElementSchema } from '../elements/MultiChannelsSelectElement.js';
import { MultiConversationsSelectElementSchema } from '../elements/MultiConversationsSelectElement.js';
import { MultiExternalSelectElementSchema } from '../elements/MultiExternalSelectElement.js';
import { MultiStaticSelectElementSchema } from '../elements/MultiStaticSelectElement.js';
import { MultiUsersSelectElementSchema } from '../elements/MultiUsersSelectElement.js';
import { OverflowElementSchema } from '../elements/OverflowElement.js';
import { RadioButtonElementSchema } from '../elements/RadioButtonElement.js';
import { StaticSelectElementSchema } from '../elements/StaticSelectElement.js';
import { TimePickerElementSchema } from '../elements/TimePickerElement.js';
import { ToggleSwitchElementSchema } from '../elements/ToggleSwitchElement.js';
import { UsersSelectElementSchema } from '../elements/UsersSelectElement.js';
import { layoutBlockishShape } from '../LayoutBlockish.js';

export const ActionsBlockSchema = z.object({
	type: z.literal('actions'),
	elements: z
		.array(
			z.discriminatedUnion('type', [
				ButtonElementSchema,
				ChannelsSelectElementSchema,
				ConversationsSelectElementSchema,
				DatePickerElementSchema,
				DateTimePickerElementSchema,
				ExternalSelectElementSchema,
				LinearScaleElementSchema,
				MultiChannelsSelectElementSchema,
				MultiConversationsSelectElementSchema,
				MultiExternalSelectElementSchema,
				MultiStaticSelectElementSchema,
				MultiUsersSelectElementSchema,
				OverflowElementSchema,
				StaticSelectElementSchema,
				UsersSelectElementSchema,
				ToggleSwitchElementSchema,
				CheckboxElementSchema,
				RadioButtonElementSchema,
				TimePickerElementSchema,
			]),
		)
		.readonly(),
	...layoutBlockishShape,
});

export type ActionsBlock = z.infer<typeof ActionsBlockSchema>;
