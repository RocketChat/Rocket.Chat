import { parseOptions, toEditorValue, toFormDefinition } from './formEditorValue';

describe('XMPP form editor value (fmn-spiral-6 pubsub-forms R11)', () => {
	it('reads one option per line, as value = label or a value alone', () => {
		expect(parseOptions('green = Green: fully operational\n\n  amber  \nred =  ')).toEqual([
			{ value: 'green', label: 'Green: fully operational' },
			{ value: 'amber', label: 'amber' },
			{ value: 'red', label: 'red' },
		]);
	});

	it('gives back the definition it was given', () => {
		const form = {
			slug: 'sitrep',
			title: 'SITREP',
			description: 'Situation report',
			rid: 'ops',
			fields: [
				{ var: 'unit', label: 'Unit', type: 'text-single' as const, required: true, regex: '[A-Z]+' },
				{ var: 'n', label: 'Strength', type: 'number' as const, required: false, min: '0', max: '10' },
				{
					var: 'status',
					label: 'Status',
					type: 'list-single' as const,
					required: true,
					options: [
						{ value: 'green', label: 'Green' },
						{ value: 'red', label: 'red' },
					],
				},
			],
		};

		expect(toFormDefinition(toEditorValue(form))).toEqual(form);
	});

	it('leaves out what a field type does not use, and empty parts', () => {
		const value = toEditorValue();
		value.slug = ' sitrep ';
		value.title = 'SITREP';
		value.rid = 'ops';
		value.fields = [
			{ ...value.fields[0], var: 'unit', label: 'Unit', type: 'boolean', options: 'a', min: '1', regex: 'x', description: ' ' },
		];

		expect(toFormDefinition(value)).toEqual({
			slug: 'sitrep',
			title: 'SITREP',
			rid: 'ops',
			fields: [{ var: 'unit', label: 'Unit', type: 'boolean', required: false }],
		});
	});
});
