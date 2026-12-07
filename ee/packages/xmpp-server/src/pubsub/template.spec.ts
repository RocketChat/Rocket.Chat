import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { buildSubmittedForm, buildTemplateForm, carriesMedia, checkSubmission } from './template';
import type { FormTemplate } from './template';
import { parseDataForm } from '../xml/dataForm';
import { NS_DATA_FORMS, NS_XDATA_LAYOUT, NS_XDATA_VALIDATE } from '../xml/namespaces';

const stanza = (text: string): Element => parse(text) as unknown as Element;

const SITREP: FormTemplate = {
	formType: 'https://rc.tld/xmpp/forms/sitrep',
	title: 'SITREP',
	description: 'Situation report',
	fields: [
		{ var: 'unit', label: 'Unit', type: 'text-single', required: true, regex: '[A-Z0-9-]+' },
		{ var: 'dtg', label: 'Date-time group', type: 'datetime', required: true, min: '2026-01-01T00:00:00Z' },
		{ var: 'strength', label: 'Strength', type: 'number', required: false, min: '0', max: '1000' },
		{
			var: 'status',
			label: 'Status',
			type: 'list-single',
			required: true,
			options: [
				{ label: 'Green', value: 'green' },
				{ label: 'Red', value: 'red' },
			],
		},
		{
			var: 'needs',
			label: 'Needs',
			type: 'list-multi',
			required: false,
			options: [
				{ label: 'Fuel', value: 'fuel' },
				{ label: 'Water', value: 'water' },
			],
		},
		{ var: 'casualties', label: 'Casualties', type: 'boolean', required: false },
		{ var: 'remarks', label: 'Remarks', type: 'text-multi', required: false },
	],
};

/** A submit form for SITREP with the given values, every other field left out */
const submitted = (values: Record<string, string[]>, formType = SITREP.formType) =>
	parseDataForm(
		xml(
			buildSubmittedForm(
				formType,
				Object.entries(values).map(([name, given]) => ({ var: name, values: given })),
			),
		),
	);

const xml = (form: Element): Element => {
	const item = stanza('<item/>');
	item.cnode(form);
	return item;
};

const valid = { unit: ['1-BN'], dtg: ['2026-12-07T10:00:00Z'], status: ['green'] };

describe('form templates (fmn-spiral-6 pubsub-forms R2, R11)', () => {
	it('R2, R11: the template item is the empty form with its title, FORM_TYPE, labels, options and required flags', () => {
		const form = buildTemplateForm(SITREP);
		const fields = form.getChildren('field');

		expect(form.attrs).toEqual({ xmlns: NS_DATA_FORMS, type: 'form' });
		expect(form.getChildText('title')).toBe('SITREP');
		expect(form.getChildText('instructions')).toBe('Situation report');
		expect(fields[0].attrs).toEqual({ var: 'FORM_TYPE', type: 'hidden' });
		expect(fields[0].getChildText('value')).toBe(SITREP.formType);
		expect(fields.slice(1).map((field) => [field.attrs.var, field.attrs.type, field.attrs.label, !!field.getChild('required')])).toEqual([
			['unit', 'text-single', 'Unit', true],
			['dtg', 'text-single', 'Date-time group', true],
			['strength', 'text-single', 'Strength', false],
			['status', 'list-single', 'Status', true],
			['needs', 'list-multi', 'Needs', false],
			['casualties', 'boolean', 'Casualties', false],
			['remarks', 'text-multi', 'Remarks', false],
		]);
		expect(fields[4].getChildren('option').map((option) => [option.attrs.label, option.getChildText('value')])).toEqual([
			['Green', 'green'],
			['Red', 'red'],
		]);
	});

	it('R11: carries the XEP-0122 rules of date-times, numbers and patterns, and the field order as one XEP-0141 page', () => {
		const fields = buildTemplateForm(SITREP).getChildren('field');
		const validate = (index: number) => fields[index].getChild('validate', NS_XDATA_VALIDATE);

		expect(validate(1)?.attrs.datatype).toBe('xs:string');
		expect(validate(1)?.getChildText('regex')).toBe('[A-Z0-9-]+');
		expect(validate(2)?.attrs.datatype).toBe('xs:dateTime');
		expect(validate(2)?.getChild('range')?.attrs).toEqual({ min: '2026-01-01T00:00:00Z' });
		expect(validate(3)?.getChild('range')?.attrs).toEqual({ min: '0', max: '1000' });
		expect(validate(4)).toBeUndefined();
		const page = buildTemplateForm(SITREP).getChild('page', NS_XDATA_LAYOUT);
		expect(page?.getChildren('fieldref').map((ref) => ref.attrs.var)).toEqual(SITREP.fields.map((field) => field.var));
	});
});

describe('completed forms (fmn-spiral-6 pubsub-forms R5)', () => {
	it('R5: keeps the filled-in fields of a valid form, in the template order and with its labels', () => {
		const checked = checkSubmission(
			SITREP,
			submitted({ ...valid, casualties: ['true'], needs: ['water', 'fuel', 'water'], strength: [' 42 '], unknown: ['x'] }) as never,
		);

		expect(checked).toEqual({
			ok: true,
			fields: [
				{ var: 'unit', label: 'Unit', type: 'text-single', values: ['1-BN'] },
				{ var: 'dtg', label: 'Date-time group', type: 'datetime', values: ['2026-12-07T10:00:00Z'] },
				{ var: 'strength', label: 'Strength', type: 'number', values: ['42'] },
				{ var: 'status', label: 'Status', type: 'list-single', values: ['green'] },
				{ var: 'needs', label: 'Needs', type: 'list-multi', values: ['water', 'fuel'] },
				{ var: 'casualties', label: 'Casualties', type: 'boolean', values: ['1'] },
			],
		});
	});

	it.each([
		['a form of another FORM_TYPE', submitted(valid, 'urn:other')],
		['a form that is not submitted', parseDataForm(xml(stanza(`<x xmlns='jabber:x:data' type='form'/>`)))],
		['a missing required field', submitted({ unit: ['1-BN'], status: ['green'] })],
		['a value off its pattern', submitted({ ...valid, unit: ['1 bn'] })],
		['a date-time that is not XEP-0082', submitted({ ...valid, dtg: ['07/12/2026'] })],
		['a date-time before its range', submitted({ ...valid, dtg: ['2025-12-07T10:00:00Z'] })],
		['a number out of range', submitted({ ...valid, strength: ['1001'] })],
		['a number that is not one', submitted({ ...valid, strength: ['many'] })],
		['a value that is not an option', submitted({ ...valid, status: ['amber'] })],
		['two values for a single field', submitted({ ...valid, status: ['green', 'red'] })],
		['a boolean that is not one', submitted({ ...valid, casualties: ['maybe'] })],
		['a value too long', submitted({ ...valid, remarks: ['x'.repeat(10_001)] })],
	])('R5: refuses %s', (_case, form) => {
		expect(checkSubmission(SITREP, form as never).ok).toBe(false);
	});

	it('R5: finds media in a field, which no form takes (SREQ-67)', () => {
		const form = stanza(`<x xmlns='jabber:x:data' type='submit'><field var='photo'><media xmlns='urn:xmpp:media-element'/></field></x>`);

		expect(carriesMedia(form)).toBe(true);
		expect(carriesMedia(buildSubmittedForm('urn:x', [{ var: 'a', values: ['b'] }]))).toBe(false);
	});
});
