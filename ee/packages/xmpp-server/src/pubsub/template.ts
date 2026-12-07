import type Element from 'ltx/lib/Element';

import { xml } from '../xml/build';
import type { DataForm } from '../xml/dataForm';
import { NS_DATA_FORMS, NS_XDATA_LAYOUT, NS_XDATA_VALIDATE } from '../xml/namespaces';

/** The kinds of field a form asks for; a date-time and a number are single-line texts XEP-0122 constrains (fmn-spiral-6 pubsub-forms R11) */
export type FormFieldType = 'text-single' | 'text-multi' | 'list-single' | 'list-multi' | 'boolean' | 'datetime' | 'number';

export const FORM_FIELD_TYPES: readonly FormFieldType[] = [
	'text-single',
	'text-multi',
	'list-single',
	'list-multi',
	'boolean',
	'datetime',
	'number',
];

export type FormFieldDefinition = {
	var: string;
	label: string;
	type: FormFieldType;
	required: boolean;
	description?: string;
	options?: Array<{ label: string; value: string }>;
	min?: string;
	max?: string;
	regex?: string;
};

/** What a form asks, as its template item carries it */
export type FormTemplate = {
	/** The form's FORM_TYPE (XEP-0068), which a completed form must repeat */
	formType: string;
	title: string;
	description?: string;
	fields: FormFieldDefinition[];
};

/** A field of a completed form that passed validation, with its values as the form will keep them */
export type SubmittedField = { var: string; label: string; type: FormFieldType; values: string[] };

/** The most fields a form has, the most options a list offers, and the longest value a field takes (fmn-spiral-6 pubsub-forms R5, R11) */
export const FORM_LIMITS = {
	fields: 50,
	options: 100,
	singleLineLength: 1024,
	multiLineLength: 10_000,
	regexLength: 256,
} as const;

/** XEP-0082 DateTime: a date, a time to the second with optional fraction, and a zone */
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
/** xs:decimal */
const DECIMAL = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;
/** The values XEP-0004 allows a boolean field, read as true */
const TRUE_VALUES = ['1', 'true'];
const BOOLEAN_VALUES = ['0', '1', 'false', 'true'];

const xsDatatypeOf = (type: FormFieldType): string | undefined => {
	switch (type) {
		case 'datetime':
			return 'xs:dateTime';
		case 'number':
			return 'xs:decimal';
		default:
			return undefined;
	}
};

/** The XEP-0004 type a field travels as */
const wireTypeOf = (type: FormFieldType): string => (type === 'datetime' || type === 'number' ? 'text-single' : type);

/** The XEP-0122 rules a field's values follow, when it has any */
function buildValidation(field: FormFieldDefinition): Element | undefined {
	const datatype = xsDatatypeOf(field.type) ?? (field.regex ? 'xs:string' : undefined);
	if (!datatype) {
		return undefined;
	}
	const hasRange = (field.type === 'datetime' || field.type === 'number') && (field.min !== undefined || field.max !== undefined);
	let method: Element;
	if (hasRange) {
		method = xml('range', { min: field.min, max: field.max });
	} else if (field.regex && field.type === 'text-single') {
		method = xml('regex', {}, field.regex);
	} else {
		method = xml('basic');
	}
	return xml('validate', { xmlns: NS_XDATA_VALIDATE, datatype }, method);
}

/** The template item's payload: the empty XEP-0004 form, its XEP-0122 rules, and its fields in order as one XEP-0141 page (R2, R11) */
export function buildTemplateForm(template: FormTemplate): Element {
	return xml(
		'x',
		{ xmlns: NS_DATA_FORMS, type: 'form' },
		xml('title', {}, template.title),
		template.description ? xml('instructions', {}, template.description) : undefined,
		xml('field', { var: 'FORM_TYPE', type: 'hidden' }, xml('value', {}, template.formType)),
		...template.fields.map((field) =>
			xml(
				'field',
				{ var: field.var, type: wireTypeOf(field.type), label: field.label },
				field.description ? xml('desc', {}, field.description) : undefined,
				field.required ? xml('required') : undefined,
				buildValidation(field),
				...(field.options ?? []).map((option) => xml('option', { label: option.label }, xml('value', {}, option.value))),
			),
		),
		xml('page', { xmlns: NS_XDATA_LAYOUT, label: template.title }, ...template.fields.map((field) => xml('fieldref', { var: field.var }))),
	);
}

/** A completed form as it travels: an XEP-0004 `submit` form of `formType` with the given values */
export function buildSubmittedForm(formType: string, fields: Array<Pick<SubmittedField, 'var' | 'values'>>): Element {
	return xml(
		'x',
		{ xmlns: NS_DATA_FORMS, type: 'submit' },
		xml('field', { var: 'FORM_TYPE', type: 'hidden' }, xml('value', {}, formType)),
		...fields.map((field) => xml('field', { var: field.var }, ...field.values.map((value) => xml('value', {}, value)))),
	);
}

/** Whether a field of a submitted form carries media (XEP-0221), which no form takes (SREQ-67) */
export function carriesMedia(form: Element): boolean {
	return form.getChildren('field').some((field) => field.getChildElements().some((child) => child.name === 'media'));
}

export type SubmissionCheck = { ok: true; fields: SubmittedField[] } | { ok: false; reason: string };

const compareDates = (a: string, b: string): number => Date.parse(a) - Date.parse(b);

/** Whether `value` stays within the field's XEP-0122 range */
function inRange(field: FormFieldDefinition, value: string): boolean {
	const compare = field.type === 'number' ? (a: string, b: string) => Number(a) - Number(b) : compareDates;
	return (field.min === undefined || compare(value, field.min) >= 0) && (field.max === undefined || compare(value, field.max) <= 0);
}

/** The regular expression a field's XEP-0122 regex stands for: the whole value must match it */
export function fieldPattern(regex: string): RegExp | undefined {
	try {
		return new RegExp(`^(?:${regex})$`, 'u');
	} catch {
		return undefined;
	}
}

/** Why one field's values are refused, or the values it keeps */
function checkField(field: FormFieldDefinition, raw: string[]): { values: string[] } | { reason: string } {
	const values = field.type === 'text-multi' ? raw : raw.filter((value) => value.trim() !== '');
	if (!values.length || (field.type === 'text-multi' && values.join('').trim() === '')) {
		return field.required ? { reason: `${field.var} is required` } : { values: [] };
	}
	const multiple = field.type === 'list-multi' || field.type === 'text-multi';
	if (!multiple && values.length > 1) {
		return { reason: `${field.var} takes one value` };
	}
	const limit = field.type === 'text-multi' ? FORM_LIMITS.multiLineLength : FORM_LIMITS.singleLineLength;
	if (values.join('\n').length > limit) {
		return { reason: `${field.var} is too long` };
	}
	switch (field.type) {
		case 'boolean':
			if (!BOOLEAN_VALUES.includes(values[0])) {
				return { reason: `${field.var} is not a boolean` };
			}
			return { values: [TRUE_VALUES.includes(values[0]) ? '1' : '0'] };
		case 'list-single':
		case 'list-multi': {
			const offered = new Set((field.options ?? []).map((option) => option.value));
			return values.every((value) => offered.has(value)) ? { values: [...new Set(values)] } : { reason: `${field.var} is not an option` };
		}
		case 'number':
			if (!DECIMAL.test(values[0].trim()) || !inRange(field, values[0].trim())) {
				return { reason: `${field.var} is not a number in range` };
			}
			return { values: [values[0].trim()] };
		case 'datetime':
			if (!DATE_TIME.test(values[0].trim()) || Number.isNaN(Date.parse(values[0].trim())) || !inRange(field, values[0].trim())) {
				return { reason: `${field.var} is not a date and time in range` };
			}
			return { values: [values[0].trim()] };
		case 'text-single':
			if (field.regex && !fieldPattern(field.regex)?.test(values[0])) {
				return { reason: `${field.var} does not match its pattern` };
			}
			return { values };
		default:
			return { values };
	}
}

/**
 * The fields a completed form keeps, or why it is refused: it must be a `submit` form of the template's FORM_TYPE whose
 * required fields are filled in and whose values follow the template's rules (fmn-spiral-6 pubsub-forms R5). Fields the
 * template does not have are left out.
 */
export function checkSubmission(template: FormTemplate, form: DataForm): SubmissionCheck {
	if (form.type !== 'submit') {
		return { ok: false, reason: 'Not a submitted form' };
	}
	if (form.formType !== template.formType) {
		return { ok: false, reason: 'FORM_TYPE does not match the form' };
	}
	const fields: SubmittedField[] = [];
	for (const field of template.fields) {
		const checked = checkField(field, form.fields.find((submitted) => submitted.var === field.var)?.values ?? []);
		if ('reason' in checked) {
			return { ok: false, reason: checked.reason };
		}
		if (checked.values.length) {
			fields.push({ var: field.var, label: field.label, type: field.type, values: checked.values });
		}
	}
	return { ok: true, fields };
}
