import * as z from 'zod';

import { ChannelsSelectElementSchema } from '../elements/ChannelsSelectElement.js';
import { CheckboxElementSchema } from '../elements/CheckboxElement.js';
import { ConversationsSelectElementSchema } from '../elements/ConversationsSelectElement.js';
import { DatePickerElementSchema } from '../elements/DatePickerElement.js';
import { DateTimePickerElementSchema } from '../elements/DateTimePickerElement.js';
import { EmailTextInputElementSchema } from '../elements/EmailTextInputElement.js';
import { ExternalSelectElementSchema } from '../elements/ExternalSelectElement.js';
import { FileInputElementSchema } from '../elements/FileInputElement.js';
import { LinearScaleElementSchema } from '../elements/LinearScaleElement.js';
import { MultiChannelsSelectElementSchema } from '../elements/MultiChannelsSelectElement.js';
import { MultiConversationsSelectElementSchema } from '../elements/MultiConversationsSelectElement.js';
import { MultiExternalSelectElementSchema } from '../elements/MultiExternalSelectElement.js';
import { MultiStaticSelectElementSchema } from '../elements/MultiStaticSelectElement.js';
import { MultiUsersSelectElementSchema } from '../elements/MultiUsersSelectElement.js';
import { NumberInputElementSchema } from '../elements/NumberInputElement.js';
import { PlainTextInputElementSchema } from '../elements/PlainTextInputElement.js';
import { RadioButtonElementSchema } from '../elements/RadioButtonElement.js';
import { RichTextInputElementSchema } from '../elements/RichTextInputElement.js';
import { StaticSelectElementSchema } from '../elements/StaticSelectElement.js';
import { TimePickerElementSchema } from '../elements/TimePickerElement.js';
import { ToggleSwitchElementSchema } from '../elements/ToggleSwitchElement.js';
import { UrlTextInputElementSchema } from '../elements/UrlTextInputElement.js';
import { UsersSelectElementSchema } from '../elements/UsersSelectElement.js';
import { layoutBlockishShape } from '../LayoutBlockish.js';
import { PlainTextSchema } from '../text/PlainText.js';

export const InputBlockSchema = z.object({
	type: z.literal('input'),
	label: PlainTextSchema,
	element: z.discriminatedUnion('type', [
		ChannelsSelectElementSchema,
		ConversationsSelectElementSchema,
		DatePickerElementSchema,
		DateTimePickerElementSchema,
		ExternalSelectElementSchema,
		FileInputElementSchema,
		LinearScaleElementSchema,
		MultiChannelsSelectElementSchema,
		MultiConversationsSelectElementSchema,
		MultiExternalSelectElementSchema,
		MultiStaticSelectElementSchema,
		MultiUsersSelectElementSchema,
		PlainTextInputElementSchema,
		NumberInputElementSchema,
		EmailTextInputElementSchema,
		UrlTextInputElementSchema,
		StaticSelectElementSchema,
		UsersSelectElementSchema,
		CheckboxElementSchema,
		RadioButtonElementSchema,
		RichTextInputElementSchema,
		TimePickerElementSchema,
		ToggleSwitchElementSchema,
	]),
	hint: PlainTextSchema.optional(),
	optional: z.boolean().optional(),
	...layoutBlockishShape,
});

export type InputBlock = z.infer<typeof InputBlockSchema>;
