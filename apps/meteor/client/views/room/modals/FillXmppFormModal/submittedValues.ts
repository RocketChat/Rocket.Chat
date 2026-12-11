import type { IXmppFormField } from '@rocket.chat/core-typings';

/** What one field's input holds: a text, the options picked, or whether a box is ticked */
export type XmppFormInputValue = string | string[] | boolean;

/** The empty value of a field's input */
export const emptyInputValue = (field: Pick<IXmppFormField, 'type'>): XmppFormInputValue => {
	switch (field.type) {
		case 'boolean':
			return false;
		case 'list-multi':
			return [];
		default:
			return '';
	}
};

/** A `datetime-local` input's value, read in the user's time zone, as an XEP-0082 date and time in UTC */
const toXmppDateTime = (local: string): string | undefined => {
	const time = new Date(local);
	return Number.isNaN(time.getTime()) ? undefined : time.toISOString();
};

/** The values a completed form sends for each field, as XEP-0004 values; a field left empty sends none */
export const toSubmittedValues = (fields: Pick<IXmppFormField, 'var' | 'type'>[], inputs: XmppFormInputValue[]): Record<string, string[]> =>
	Object.fromEntries(
		fields.map((field, index) => {
			const input = inputs[index] ?? emptyInputValue(field);
			if (typeof input === 'boolean') {
				return [field.var, [input ? '1' : '0']];
			}
			if (Array.isArray(input)) {
				return [field.var, input];
			}
			if (!input.trim()) {
				return [field.var, []];
			}
			if (field.type === 'datetime') {
				const value = toXmppDateTime(input);
				return [field.var, value ? [value] : [input]];
			}
			return [field.var, field.type === 'text-multi' ? input.split('\n') : [input.trim()]];
		}),
	);
