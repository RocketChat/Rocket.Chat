import type { PlainText } from './text/PlainText.js';
import type { TextObject } from './TextObject.js';

export type Option = {
	text: TextObject;
	value: string;
	description?: PlainText;
	url?: string;
};
