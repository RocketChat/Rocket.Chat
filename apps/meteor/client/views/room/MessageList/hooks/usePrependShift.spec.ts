import { renderHook } from '@testing-library/react';

import { usePrependShift } from './usePrependShift';

const setup = (...initialRows: string[][]) => {
	const { result, rerender } = renderHook(
		({ rows }) => usePrependShift(rows[0]?.[0], new Map(rows.flatMap((ids, index) => ids.map((id) => [id, index] as const)))),
		{ initialProps: { rows: initialRows } },
	);
	return { result, update: (...rows: string[][]) => rerender({ rows }) };
};

describe('usePrependShift', () => {
	it('does not shift on the first render', () => {
		const { result } = setup(['b'], ['c']);

		expect(result.current).toBe(false);
	});

	it('shifts only in the render that adds older messages above the listed ones', () => {
		const { result, update } = setup(['b'], ['c']);

		update(['a'], ['b'], ['c']);
		expect(result.current).toBe(true);

		update(['a'], ['b'], ['c']);
		expect(result.current).toBe(false);
	});

	it('shifts when the older messages end with a file that joins the first group', () => {
		const { result, update } = setup(['b2', 'b3'], ['c']);

		update(['a'], ['b1', 'b2', 'b3'], ['c']);

		expect(result.current).toBe(true);
	});

	it('does not shift when the older messages only join the first group', () => {
		const { result, update } = setup(['b2', 'b3'], ['c']);

		update(['b1', 'b2', 'b3'], ['c']);

		expect(result.current).toBe(false);
	});

	it('does not shift when messages are added at the end', () => {
		const { result, update } = setup(['b'], ['c']);

		update(['b'], ['c'], ['d']);

		expect(result.current).toBe(false);
	});

	it('does not shift when the list is replaced by another window', () => {
		const { result, update } = setup(['b'], ['c']);

		update(['x'], ['y']);

		expect(result.current).toBe(false);
	});
});
