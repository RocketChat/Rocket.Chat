import type Element from 'ltx/lib/Element';

import { NS_DATA_FORMS } from './namespaces';

/** A field of an XEP-0004 data form as another entity sent it */
export type DataFormField = {
	var: string;
	type: string;
	label?: string;
	required: boolean;
	values: string[];
};

/** An XEP-0004 data form as another entity sent it; `reported` and `items` belong to a multi-item result */
export type DataForm = {
	type: string;
	formType?: string;
	instructions?: string;
	fields: DataFormField[];
	reported: Array<Pick<DataFormField, 'var' | 'label' | 'type'>>;
	items: DataFormField[][];
};

const fieldsOf = (parent: Element): DataFormField[] =>
	parent
		.getChildren('field')
		.filter((field) => !!field.attrs.var)
		.map((field) => ({
			var: field.attrs.var,
			type: field.attrs.type ?? 'text-single',
			...(field.attrs.label && { label: field.attrs.label }),
			required: !!field.getChild('required'),
			values: field.getChildren('value').map((value) => value.getText()),
		}));

/** The data form `parent` carries, or none */
export function parseDataForm(parent: Element): DataForm | undefined {
	const x = parent.getChild('x', NS_DATA_FORMS);
	if (!x) {
		return undefined;
	}
	const fields = fieldsOf(x);
	const reported = x.getChild('reported');
	return {
		type: x.attrs.type ?? 'form',
		formType: fields.find((field) => field.var === 'FORM_TYPE')?.values[0],
		...(x.getChildText('instructions') && { instructions: x.getChildText('instructions') as string }),
		fields: fields.filter((field) => field.var !== 'FORM_TYPE'),
		reported: reported ? fieldsOf(reported).map(({ var: name, label, type }) => ({ var: name, type, ...(label && { label }) })) : [],
		items: x.getChildren('item').map(fieldsOf),
	};
}
