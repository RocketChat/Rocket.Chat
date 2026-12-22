import * as z from 'zod';

import { ButtonElementSchema } from './elements/ButtonElement.js';
import { ChannelsSelectElementSchema } from './elements/ChannelsSelectElement.js';
import { CheckboxElementSchema } from './elements/CheckboxElement.js';
import { ConversationsSelectElementSchema } from './elements/ConversationsSelectElement.js';
import { DatePickerElementSchema } from './elements/DatePickerElement.js';
import { DateTimePickerElementSchema } from './elements/DateTimePickerElement.js';
import { EmailTextInputElementSchema } from './elements/EmailTextInputElement.js';
import { ExperimentalTabElementSchema } from './elements/ExperimentalTabElement.js';
import { ExternalSelectElementSchema } from './elements/ExternalSelectElement.js';
import { FeedbackButtonsElementSchema } from './elements/FeedbackButtonsElement.js';
import { FileInputElementSchema } from './elements/FileInputElement.js';
import { IconButtonElementSchema } from './elements/IconButtonElement.js';
import { FrameableIconElementSchema } from './elements/IconElement.js';
import { ImageElementSchema } from './elements/ImageElement.js';
import { LinearScaleElementSchema } from './elements/LinearScaleElement.js';
import { MultiChannelsSelectElementSchema } from './elements/MultiChannelsSelectElement.js';
import { MultiConversationsSelectElementSchema } from './elements/MultiConversationsSelectElement.js';
import { MultiExternalSelectElementSchema } from './elements/MultiExternalSelectElement.js';
import { MultiStaticSelectElementSchema } from './elements/MultiStaticSelectElement.js';
import { MultiUsersSelectElementSchema } from './elements/MultiUsersSelectElement.js';
import { NumberInputElementSchema } from './elements/NumberInputElement.js';
import { OverflowElementSchema } from './elements/OverflowElement.js';
import { PlainTextInputElementSchema } from './elements/PlainTextInputElement.js';
import { RadioButtonElementSchema } from './elements/RadioButtonElement.js';
import { RichTextInputElementSchema } from './elements/RichTextInputElement.js';
import { StaticSelectElementSchema } from './elements/StaticSelectElement.js';
import { TimePickerElementSchema } from './elements/TimePickerElement.js';
import { ToggleSwitchElementSchema } from './elements/ToggleSwitchElement.js';
import { UrlTextInputElementSchema } from './elements/UrlTextInputElement.js';
import { UsersSelectElementSchema } from './elements/UsersSelectElement.js';

export const BlockElementSchema = z.discriminatedUnion('type', [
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
	PlainTextInputElementSchema,
	NumberInputElementSchema,
	EmailTextInputElementSchema,
	UrlTextInputElementSchema,
	FileInputElementSchema,
	StaticSelectElementSchema,
	UsersSelectElementSchema,
	ToggleSwitchElementSchema,
	RadioButtonElementSchema,
	RichTextInputElementSchema,
	CheckboxElementSchema,
	TimePickerElementSchema,
	ExperimentalTabElementSchema,
	ImageElementSchema,
	FeedbackButtonsElementSchema,
	FrameableIconElementSchema,
	IconButtonElementSchema,
]);

export type BlockElement = z.infer<typeof BlockElementSchema>;
