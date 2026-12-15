import type { PlainText } from './text/PlainText.js';
import type { TextObject } from './TextObject.js';

export type ConfirmationDialog = {
	title: PlainText;
	text: TextObject;
	confirm: PlainText;
	deny: PlainText;
	style: 'primary' | 'danger';
};
