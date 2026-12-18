import { act, renderHook } from '@testing-library/react';
import type { KeyboardEvent } from 'react';

import type { OptionType } from './OptionType';
import { useCursor } from './useCursor';

const createEnterEvent = () =>
	({
		keyCode: 13,
		key: 'Enter',
		preventDefault: jest.fn(),
		stopPropagation: jest.fn(),
		persist: jest.fn(),
		nativeEvent: { stopImmediatePropagation: jest.fn() },
	}) as unknown as KeyboardEvent;

describe('useCursor', () => {
	it('does not call onChange on Enter when options is empty', () => {
		const onChange = jest.fn();
		const { result } = renderHook(() => useCursor(0, [], onChange));

		act(() => {
			result.current[1](createEnterEvent());
		});

		expect(onChange).not.toHaveBeenCalled();
	});

	it('does not call onChange on Enter when cursor is -1', () => {
		const onChange = jest.fn();
		const options: OptionType[] = [['1', 'Apple']];
		const { result } = renderHook(() => useCursor(-1, options, onChange));

		act(() => {
			result.current[1](createEnterEvent());
		});

		expect(onChange).not.toHaveBeenCalled();
	});

	it('calls onChange on Enter when cursor points to a valid option', () => {
		const onChange = jest.fn();
		const options: OptionType[] = [['1', 'Apple']];
		const { result } = renderHook(() => useCursor(0, options, onChange));

		act(() => {
			result.current[1](createEnterEvent());
		});

		expect(onChange).toHaveBeenCalledWith(['1', 'Apple'], expect.any(Array));
	});
});
