import type { IMessage } from '@rocket.chat/core-typings';
import { renderHook } from '@testing-library/react';

import { usePrependShift } from './usePrependShift';

const list = (...ids: string[]) => ids.map((_id) => ({ _id }) as IMessage);

describe('usePrependShift', () => {
	it('does not shift on the first render', () => {
		const { result } = renderHook(() => usePrependShift(list('b', 'c')));

		expect(result.current).toBe(false);
	});

	it('shifts only in the render that adds older messages above the listed ones', () => {
		const { result, rerender } = renderHook(({ messages }) => usePrependShift(messages), { initialProps: { messages: list('b', 'c') } });

		rerender({ messages: list('a', 'b', 'c') });
		expect(result.current).toBe(true);

		rerender({ messages: list('a', 'b', 'c') });
		expect(result.current).toBe(false);
	});

	it('does not shift when messages are added at the end', () => {
		const { result, rerender } = renderHook(({ messages }) => usePrependShift(messages), { initialProps: { messages: list('b', 'c') } });

		rerender({ messages: list('b', 'c', 'd') });

		expect(result.current).toBe(false);
	});

	it('does not shift when the list is replaced by another window', () => {
		const { result, rerender } = renderHook(({ messages }) => usePrependShift(messages), { initialProps: { messages: list('b', 'c') } });

		rerender({ messages: list('x', 'y') });

		expect(result.current).toBe(false);
	});
});
