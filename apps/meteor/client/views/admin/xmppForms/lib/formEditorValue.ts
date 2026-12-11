import type { IXmppFormField, XmppFormFieldType } from '@rocket.chat/core-typings';

/** A field as the editor holds it: every part a string, the options one per line */
export type XmppFormFieldEditorValue = {
	var: string;
	label: string;
	type: XmppFormFieldType;
	required: boolean;
	description: string;
	/** One option per line, as `value = label`, or the value alone when it is its own label; a value holds no `=` */
	options: string;
	min: string;
	max: string;
	regex: string;
};

export type XmppFormEditorValue = {
	slug: string;
	title: string;
	description: string;
	rid: string;
	fields: XmppFormFieldEditorValue[];
};

const OPTION_SEPARATOR = ' = ';

export const isListType = (type: XmppFormFieldType): boolean => type === 'list-single' || type === 'list-multi';

export const isRangedType = (type: XmppFormFieldType): boolean => type === 'number' || type === 'datetime';

export const emptyFieldEditorValue = (): XmppFormFieldEditorValue => ({
	var: '',
	label: '',
	type: 'text-single',
	required: false,
	description: '',
	options: '',
	min: '',
	max: '',
	regex: '',
});

/** The options a field's lines describe, in order */
export const parseOptions = (lines: string): Array<{ label: string; value: string }> =>
	lines
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean)
		.map((line) => {
			const at = line.indexOf('=');
			if (at < 0) {
				return { value: line, label: line };
			}
			const value = line.slice(0, at).trim();
			return { value, label: line.slice(at + 1).trim() || value };
		});

const formatOptions = (options: IXmppFormField['options']): string =>
	(options ?? []).map(({ value, label }) => (label === value ? value : `${value}${OPTION_SEPARATOR}${label}`)).join('\n');

/** The editor's value for a published form, or for a new one */
export const toEditorValue = (form?: {
	slug: string;
	title: string;
	description?: string;
	rid: string;
	fields: IXmppFormField[];
}): XmppFormEditorValue => ({
	slug: form?.slug ?? '',
	title: form?.title ?? '',
	description: form?.description ?? '',
	rid: form?.rid ?? '',
	fields: form?.fields.map((field) => ({
		var: field.var,
		label: field.label,
		type: field.type,
		required: field.required,
		description: field.description ?? '',
		options: formatOptions(field.options),
		min: field.min ?? '',
		max: field.max ?? '',
		regex: field.regex ?? '',
	})) ?? [emptyFieldEditorValue()],
});

const filled = (value: string): string | undefined => value.trim() || undefined;

/** The definition the editor describes, with only the parts each field's type uses */
export const toFormDefinition = ({ slug, title, description, rid, fields }: XmppFormEditorValue) => ({
	slug: slug.trim(),
	title: title.trim(),
	...(filled(description) && { description: description.trim() }),
	rid,
	fields: fields.map((field): IXmppFormField => {
		const min = isRangedType(field.type) ? filled(field.min) : undefined;
		const max = isRangedType(field.type) ? filled(field.max) : undefined;
		const regex = field.type === 'text-single' ? filled(field.regex) : undefined;
		return {
			var: field.var.trim(),
			label: field.label.trim(),
			type: field.type,
			required: field.required,
			...(filled(field.description) && { description: field.description.trim() }),
			...(isListType(field.type) && { options: parseOptions(field.options) }),
			...(min && { min }),
			...(max && { max }),
			...(regex && { regex }),
		};
	}),
});
