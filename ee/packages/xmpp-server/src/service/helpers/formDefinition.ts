import type { IXmppForm, IXmppFormField, MessageAttachmentDefault } from '@rocket.chat/core-typings';

import { TEMPLATE_NODE_PREFIX } from '../../pubsub/forms';
import { FORM_FIELD_TYPES, FORM_LIMITS, fieldPattern } from '../../pubsub/template';
import type { FormTemplate, SubmittedField } from '../../pubsub/template';

/** What an administrator gives to publish or edit a form (fmn-spiral-6 pubsub-forms R11) */
export type FormDefinition = Pick<IXmppForm, 'slug' | 'title' | 'rid' | 'fields'> & { description?: string };

/** Why a definition is refused, naming the field at fault when one is */
export type FormDefinitionProblem = { reason: 'invalid-slug' | 'invalid-definition'; field?: string; detail: string };

const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;
const FIELD_VAR = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const DECIMAL = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;
const MAX_TITLE = 100;
const MAX_DESCRIPTION = 1000;
const MAX_LABEL = 200;
const MAX_OPTION_VALUE = 256;

/** The pub-sub name of a form: what follows the XEP-0346 node prefixes, led by the domain that publishes it */
export const formNameOf = (domain: string, slug: string): string => `${domain}/${slug}`;

/** The node a remote client reads a form's template from, at the pub-sub service of `domain` (XEP-0346) */
export const formTemplateNodeOf = (domain: string, slug: string): string => `${TEMPLATE_NODE_PREFIX}${formNameOf(domain, slug)}`;

/** The FORM_TYPE of a form (XEP-0068): a URI under the publishing domain, the same for every version */
export const formTypeOf = (domain: string, slug: string): string => `https://${domain}/xmpp/forms/${slug}`;

/** The slug a pub-sub name names on this domain, or none when it names a form of another domain */
export function slugOfName(domain: string, name: string): string | undefined {
	const prefix = `${domain}/`;
	return name.startsWith(prefix) ? name.slice(prefix.length) : undefined;
}

export function formTemplateOf(form: Pick<IXmppForm, 'slug' | 'title' | 'description' | 'fields'>, domain: string): FormTemplate {
	return {
		formType: formTypeOf(domain, form.slug),
		title: form.title,
		...(form.description && { description: form.description }),
		fields: form.fields,
	};
}

const isBound = (type: IXmppFormField['type'], value: string): boolean =>
	type === 'number' ? DECIMAL.test(value) : DATE_TIME.test(value) && !Number.isNaN(Date.parse(value));

/** Whether a list offers between one and the most options, each named once, and any other field offers none */
function optionsFit(field: IXmppFormField): boolean {
	if (field.type !== 'list-single' && field.type !== 'list-multi') {
		return !field.options?.length;
	}
	const options = field.options ?? [];
	const values = options.map((option) => option.value);
	return (
		values.length > 0 &&
		values.length <= FORM_LIMITS.options &&
		new Set(values).size === values.length &&
		options.every((option) => option.value.trim() && option.value.length <= MAX_OPTION_VALUE && option.label.trim())
	);
}

/** Why one field's definition is refused, if it is */
function problemOfField(field: IXmppFormField): string | undefined {
	if (!FIELD_VAR.test(field.var) || field.var === 'FORM_TYPE') {
		return 'name';
	}
	if (!field.label.trim() || field.label.length > MAX_LABEL) {
		return 'label';
	}
	if (!FORM_FIELD_TYPES.includes(field.type)) {
		return 'type';
	}
	if (!optionsFit(field)) {
		return 'options';
	}
	const ranged = field.type === 'number' || field.type === 'datetime';
	if ((field.min !== undefined || field.max !== undefined) && !ranged) {
		return 'range';
	}
	if (ranged && [field.min, field.max].some((bound) => bound !== undefined && !isBound(field.type, bound))) {
		return 'range';
	}
	if (ranged && field.min !== undefined && field.max !== undefined) {
		const [min, max] = field.type === 'number' ? [Number(field.min), Number(field.max)] : [Date.parse(field.min), Date.parse(field.max)];
		if (min > max) {
			return 'range';
		}
	}
	if (
		field.regex !== undefined &&
		(field.type !== 'text-single' || field.regex.length > FORM_LIMITS.regexLength || !fieldPattern(field.regex))
	) {
		return 'pattern';
	}
	return undefined;
}

/** Why an administrator's definition of a form is refused, if it is (R11) */
export function problemOfDefinition(definition: FormDefinition): FormDefinitionProblem | undefined {
	if (!SLUG.test(definition.slug)) {
		return { reason: 'invalid-slug', detail: 'slug' };
	}
	if (!definition.title.trim() || definition.title.length > MAX_TITLE) {
		return { reason: 'invalid-definition', detail: 'title' };
	}
	if ((definition.description?.length ?? 0) > MAX_DESCRIPTION) {
		return { reason: 'invalid-definition', detail: 'description' };
	}
	if (!definition.fields.length || definition.fields.length > FORM_LIMITS.fields) {
		return { reason: 'invalid-definition', detail: 'fields' };
	}
	const names = new Set<string>();
	for (const field of definition.fields) {
		const problem = problemOfField(field) ?? (names.has(field.var) ? 'duplicate' : undefined);
		if (problem) {
			return { reason: 'invalid-definition', field: field.var, detail: problem };
		}
		names.add(field.var);
	}
	return undefined;
}

/** A definition as it is stored: trimmed, with only the parts its field types use */
export function normalizeDefinition(definition: FormDefinition): FormDefinition {
	const description = definition.description?.trim();
	return {
		slug: definition.slug,
		title: definition.title.trim(),
		...(description && { description }),
		rid: definition.rid,
		fields: definition.fields.map((field) => {
			const isList = field.type === 'list-single' || field.type === 'list-multi';
			const ranged = field.type === 'number' || field.type === 'datetime';
			const description = field.description?.trim();
			return {
				var: field.var,
				label: field.label.trim(),
				type: field.type,
				required: field.required,
				...(description && { description }),
				...(isList && { options: field.options?.map((option) => ({ label: option.label.trim(), value: option.value })) }),
				...(ranged && field.min !== undefined && { min: field.min }),
				...(ranged && field.max !== undefined && { max: field.max }),
				...(field.type === 'text-single' && field.regex && { regex: field.regex }),
			};
		}),
	};
}

/** How a field's values read in the room: the options' labels, yes or no, the lines of a text (R7) */
function displayOf(field: SubmittedField, definition: IXmppFormField | undefined): string {
	switch (field.type) {
		case 'boolean':
			return field.values[0] === '1' ? 'Yes' : 'No';
		case 'list-single':
		case 'list-multi':
			return field.values.map((value) => definition?.options?.find((option) => option.value === value)?.label ?? value).join(', ');
		default:
			return field.values.join('\n');
	}
}

/** The longest value shown beside another rather than on a line of its own */
const SHORT_VALUE = 40;

/** The block a completed form shows in its room: the form's title and its fields as label-value pairs (R7, R13) */
export function formAttachmentOf(form: Pick<IXmppForm, 'title' | 'fields'>, fields: SubmittedField[]): MessageAttachmentDefault {
	return {
		title: form.title,
		fields: fields.map((field) => {
			const value = displayOf(
				field,
				form.fields.find((definition) => definition.var === field.var),
			);
			return { title: field.label, value, short: field.type !== 'text-multi' && value.length <= SHORT_VALUE };
		}),
	};
}

/** The SITREP-style form an administrator imports to test forms and as an example (R12) */
export const SITREP_TEST_FORM: Omit<FormDefinition, 'rid'> = {
	slug: 'sitrep-test',
	title: 'SITREP (test)',
	description: 'Situation report. A test form shipped with Rocket.Chat as an example, not a mission form.',
	fields: [
		{ var: 'unit', label: 'Reporting unit', type: 'text-single', required: true },
		{ var: 'dtg', label: 'Date-time group', type: 'datetime', required: true, description: 'When the report applies, in UTC' },
		{ var: 'location', label: 'Location', type: 'text-single', required: true, description: 'Grid reference or place name' },
		{
			var: 'status',
			label: 'Overall status',
			type: 'list-single',
			required: true,
			options: [
				{ label: 'Green: fully operational', value: 'green' },
				{ label: 'Amber: limited', value: 'amber' },
				{ label: 'Red: not operational', value: 'red' },
			],
		},
		{ var: 'strength', label: 'Personnel strength', type: 'number', required: false, min: '0', max: '100000' },
		{ var: 'casualties', label: 'Casualties to report', type: 'boolean', required: false },
		{
			var: 'needs',
			label: 'Support needed',
			type: 'list-multi',
			required: false,
			options: [
				{ label: 'Ammunition', value: 'ammunition' },
				{ label: 'Fuel', value: 'fuel' },
				{ label: 'Food and water', value: 'food-water' },
				{ label: 'Medical', value: 'medical' },
				{ label: 'Transport', value: 'transport' },
				{ label: 'Communications', value: 'communications' },
			],
		},
		{ var: 'remarks', label: 'Remarks', type: 'text-multi', required: false },
	],
};
