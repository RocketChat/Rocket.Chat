import { getTopAgents } from './getTopAgents';

describe('getTopAgents', () => {
	it('returns the top 5 agents by conversation count even when input is sorted ascending', () => {
		const ascending = [
			{ label: 'Agent 2', value: 1, color: '#1d74f5' },
			{ label: 'Agent 3', value: 1, color: '#1d74f5' },
			{ label: 'Agent 4', value: 1, color: '#1d74f5' },
			{ label: 'Agent 5', value: 1, color: '#1d74f5' },
			{ label: 'Agent 6', value: 1, color: '#1d74f5' },
			{ label: 'Agent 1', value: 2, color: '#1d74f5' },
		];

		const top = getTopAgents(ascending);

		expect(top).toHaveLength(5);
		expect(top[0]).toEqual({ label: 'Agent 1', value: 2, color: '#1d74f5' });
		expect(top.map((a) => a.label)).toEqual(['Agent 1', 'Agent 2', 'Agent 3', 'Agent 4', 'Agent 5']);
		// Original array order must remain unchanged for the table
		expect(ascending[0].label).toBe('Agent 2');
		expect(ascending[5].label).toBe('Agent 1');
	});

	it('returns the top 5 agents by conversation count when input is sorted by name', () => {
		const byName = [
			{ label: 'Alice', value: 2 },
			{ label: 'Bob', value: 10 },
			{ label: 'Charlie', value: 1 },
			{ label: 'Diana', value: 8 },
			{ label: 'Eve', value: 6 },
			{ label: 'Frank', value: 9 },
			{ label: 'Grace', value: 7 },
		];

		expect(getTopAgents(byName).map((a) => a.label)).toEqual(['Bob', 'Frank', 'Diana', 'Grace', 'Eve']);
	});
});
