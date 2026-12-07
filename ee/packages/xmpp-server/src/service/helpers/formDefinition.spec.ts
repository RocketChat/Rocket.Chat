import type { IXmppFormField } from '@rocket.chat/core-typings';

import { SITREP_TEST_FORM, formAttachmentOf, normalizeDefinition, problemOfDefinition, slugOfName } from './formDefinition';
import type { FormDefinition } from './formDefinition';

const definition = (fields: IXmppFormField[], overrides: Partial<FormDefinition> = {}): FormDefinition => ({
	slug: 'sitrep',
	title: 'SITREP',
	rid: 'room',
	fields,
	...overrides,
});

const text: IXmppFormField = { var: 'unit', label: 'Unit', type: 'text-single', required: true };

describe('form definitions (fmn-spiral-6 pubsub-forms R11, R12)', () => {
	it('R12: the SITREP test form is a valid definition', () => {
		expect(problemOfDefinition({ ...SITREP_TEST_FORM, rid: 'room' })).toBeUndefined();
	});

	it.each<[string, FormDefinition, { reason: string; detail: string; field?: string }]>([
		['a slug with capitals', definition([text], { slug: 'SitRep' }), { reason: 'invalid-slug', detail: 'slug' }],
		['an empty title', definition([text], { title: '  ' }), { reason: 'invalid-definition', detail: 'title' }],
		['no fields', definition([]), { reason: 'invalid-definition', detail: 'fields' }],
		[
			'a field named FORM_TYPE',
			definition([{ ...text, var: 'FORM_TYPE' }]),
			{ reason: 'invalid-definition', field: 'FORM_TYPE', detail: 'name' },
		],
		['two fields with one name', definition([text, text]), { reason: 'invalid-definition', field: 'unit', detail: 'duplicate' }],
		[
			'a list without options',
			definition([{ ...text, type: 'list-single' }]),
			{ reason: 'invalid-definition', field: 'unit', detail: 'options' },
		],
		[
			'a list offering one value twice',
			definition([
				{
					...text,
					type: 'list-multi',
					options: [
						{ label: 'A', value: 'a' },
						{ label: 'B', value: 'a' },
					],
				},
			]),
			{ reason: 'invalid-definition', field: 'unit', detail: 'options' },
		],
		[
			'options on a text',
			definition([{ ...text, options: [{ label: 'A', value: 'a' }] }]),
			{ reason: 'invalid-definition', field: 'unit', detail: 'options' },
		],
		['a range on a text', definition([{ ...text, min: '1' }]), { reason: 'invalid-definition', field: 'unit', detail: 'range' }],
		[
			'a range upside down',
			definition([{ ...text, type: 'number', min: '5', max: '1' }]),
			{ reason: 'invalid-definition', field: 'unit', detail: 'range' },
		],
		[
			'a date-time bound that is not XEP-0082',
			definition([{ ...text, type: 'datetime', min: '2026-12-07' }]),
			{ reason: 'invalid-definition', field: 'unit', detail: 'range' },
		],
		[
			'a pattern that does not compile',
			definition([{ ...text, regex: '(' }]),
			{ reason: 'invalid-definition', field: 'unit', detail: 'pattern' },
		],
		[
			'a pattern on a boolean',
			definition([{ ...text, type: 'boolean', regex: 'a' }]),
			{ reason: 'invalid-definition', field: 'unit', detail: 'pattern' },
		],
	])('R11: refuses %s', (_case, given, problem) => {
		expect(problemOfDefinition(given)).toEqual(problem);
	});

	it('R11: stores a definition trimmed, with only the parts its field types use', () => {
		expect(
			normalizeDefinition(
				definition(
					[
						{ ...text, label: ' Unit ', description: '  ', regex: '' },
						{ var: 'n', label: 'N', type: 'number', required: false, min: '0' },
					],
					{
						title: ' SITREP ',
						description: ' ',
					},
				),
			),
		).toEqual({
			slug: 'sitrep',
			title: 'SITREP',
			rid: 'room',
			fields: [
				{ var: 'unit', label: 'Unit', type: 'text-single', required: true },
				{ var: 'n', label: 'N', type: 'number', required: false, min: '0' },
			],
		});
	});

	it('R2: names only the forms of its own domain', () => {
		expect(slugOfName('rc.tld', 'rc.tld/sitrep')).toBe('sitrep');
		expect(slugOfName('rc.tld', 'other.tld/sitrep')).toBeUndefined();
	});

	it('R7: shows a completed form as its title and label-value pairs, with option labels and yes or no', () => {
		const attachment = formAttachmentOf({ ...SITREP_TEST_FORM }, [
			{ var: 'unit', label: 'Reporting unit', type: 'text-single', values: ['1-BN'] },
			{ var: 'status', label: 'Overall status', type: 'list-single', values: ['amber'] },
			{ var: 'casualties', label: 'Casualties to report', type: 'boolean', values: ['0'] },
			{ var: 'needs', label: 'Support needed', type: 'list-multi', values: ['fuel', 'medical'] },
			{ var: 'remarks', label: 'Remarks', type: 'text-multi', values: ['Quiet night', 'No contact'] },
		]);

		expect(attachment).toEqual({
			title: 'SITREP (test)',
			fields: [
				{ title: 'Reporting unit', value: '1-BN', short: true },
				{ title: 'Overall status', value: 'Amber: limited', short: true },
				{ title: 'Casualties to report', value: 'No', short: true },
				{ title: 'Support needed', value: 'Fuel, Medical', short: true },
				{ title: 'Remarks', value: 'Quiet night\nNo contact', short: false },
			],
		});
	});
});
