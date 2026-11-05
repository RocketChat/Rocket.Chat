import { getInitialValue } from './getInitialValue.js';

it('keeps an initial_date_time of 0', () => {
	expect(getInitialValue({ type: 'datetimepicker', appId: 'app', blockId: 'block', actionId: 'when', initial_date_time: 0 })).toBe(0);
});

it('keeps a linear-scale initialValue of 0', () => {
	expect(
		getInitialValue({
			type: 'linear_scale',
			appId: 'app',
			blockId: 'block',
			actionId: 'score',
			minValue: 0,
			maxValue: 10,
			initialValue: 0,
		}),
	).toBe(0);
});

it.each(['checkbox', 'checkboxes', 'toggle_switch'] as const)('starts a %s group without initialOptions as an empty list', (type) => {
	expect(getInitialValue({ type, appId: 'app', blockId: 'block', actionId: 'picked', options: [] })).toEqual([]);
});
