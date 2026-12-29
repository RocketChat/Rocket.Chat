import { BlockContext, type CheckboxElement, type MultiStaticSelectElement } from '@rocket.chat/ui-kit';
import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';

import { UiKitContext } from '../contexts/UiKitContext.js';
import { useUiKitState } from './useUiKitState.js';

describe('state function', () => {
	const context: BlockContext = BlockContext.NONE;

	it('should handle arrays', async () => {
		const element: MultiStaticSelectElement = {
			type: 'multi_static_select',
			placeholder: { type: 'plain_text', text: '' },
			options: [],
			initialValue: ['A', 'B'],
			appId: 'app-id',
			blockId: 'block-id',
			actionId: 'action-id',
		};

		const { result } = renderHook(() => useUiKitState(element, context));

		await act(async () => {
			const [, state] = result.current;
			await state({
				target: {
					value: ['C', 'D'],
				},
			});
		});

		expect(result.current[0].value).toEqual(['C', 'D']);
	});
});

describe('action function', () => {
	const context: BlockContext = BlockContext.ACTION;

	it('should handle arrays', async () => {
		const element: MultiStaticSelectElement = {
			type: 'multi_static_select',
			placeholder: { type: 'plain_text', text: '' },
			options: [],
			initialValue: ['A', 'B'],
			appId: 'app-id',
			blockId: 'block-id',
			actionId: 'action-id',
		};

		const { result } = renderHook(() => useUiKitState(element, context));

		await act(async () => {
			const [, action] = result.current;
			await action({
				target: {
					value: ['C', 'D'],
				},
			});
		});

		expect(result.current[0].value).toEqual(['C', 'D']);
	});
});

describe('checkbox selection', () => {
	const element: CheckboxElement = {
		type: 'checkbox',
		options: ['1', '12', '3'].map((value) => ({ text: { type: 'plain_text', text: value }, value })),
		appId: 'app-id',
		blockId: 'block-id',
		actionId: 'action-id',
	};

	const renderCheckbox = (block: CheckboxElement) => {
		const updateState = jest.fn();
		const action = jest.fn();
		const wrapper = ({ children }: { children: ReactNode }) =>
			createElement(UiKitContext.Provider, { value: { action, updateState, values: {} } }, children);
		const { result } = renderHook(() => useUiKitState(block, BlockContext.FORM), { wrapper });
		const toggle = async (value: string) => {
			await act(async () => {
				await result.current[1]({ target: { value } } as never);
			});
		};
		return { result, updateState, action, toggle };
	};

	it.each([
		['reports each change', { ...element, dispatchActionConfig: ['on_item_selected'] as CheckboxElement['dispatchActionConfig'] }],
		['keeps changes until submit', element],
	])('stores the whole selection in the view state when it %s', async (_, block) => {
		const { result, updateState, toggle } = renderCheckbox(block);

		await toggle('12');
		await toggle('3');
		await toggle('12');

		expect(result.current[0].value).toEqual(['3']);
		expect(updateState.mock.calls.map(([payload]) => payload.value)).toEqual([['12'], ['12', '3'], ['3']]);
	});

	it('still dispatches only the toggled option to the app', async () => {
		const { action, toggle } = renderCheckbox({ ...element, dispatchActionConfig: ['on_item_selected'] });

		await toggle('12');
		await toggle('3');

		expect(action.mock.calls.map(([payload]) => payload.value)).toEqual(['12', '3']);
	});
});
