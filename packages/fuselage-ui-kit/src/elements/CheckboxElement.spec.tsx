import { MockedServerContext } from '@rocket.chat/mock-providers';
import type * as UiKit from '@rocket.chat/ui-kit';
import { BlockContext } from '@rocket.chat/ui-kit';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { UiKitContext } from '../contexts/UiKitContext.js';
import { messageParser } from '../surfaces/index.js';
import CheckboxElement from './CheckboxElement.js';

const option = (value: string, text: string): UiKit.Option => ({ value, text: { type: 'plain_text', text } });

const renderCheckboxes = (options: UiKit.Option[]) => {
	const action = jest.fn();
	const block: UiKit.CheckboxElement = {
		type: 'checkbox',
		appId: 'test',
		blockId: 'test',
		actionId: 'test',
		options,
		dispatchActionConfig: ['on_item_selected'],
	};

	render(
		<MockedServerContext>
			<UiKitContext.Provider value={{ action, values: {} }}>
				<CheckboxElement index={0} block={block} context={BlockContext.FORM} surfaceRenderer={messageParser} />
			</UiKitContext.Provider>
		</MockedServerContext>,
	);

	return { action };
};

it('keeps every checked option checked when there is no initial selection', async () => {
	const { action } = renderCheckboxes([option('a', 'Apples'), option('b', 'Bananas'), option('c', 'Cherries')]);

	await userEvent.click(screen.getByRole('checkbox', { name: 'Apples' }));
	await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
	await userEvent.click(screen.getByRole('checkbox', { name: 'Bananas' }));
	await waitFor(() => expect(action).toHaveBeenCalledTimes(2));

	expect(action.mock.calls.map(([payload]) => payload.value)).toEqual(['a', 'b']);
	expect(screen.getByRole('checkbox', { name: 'Apples' })).toBeChecked();
	expect(screen.getByRole('checkbox', { name: 'Bananas' })).toBeChecked();
	expect(screen.getByRole('checkbox', { name: 'Cherries' })).not.toBeChecked();
});

it('unchecks an option when it is clicked again', async () => {
	const { action } = renderCheckboxes([option('a', 'Apples'), option('b', 'Bananas')]);

	await userEvent.click(screen.getByRole('checkbox', { name: 'Apples' }));
	await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
	await userEvent.click(screen.getByRole('checkbox', { name: 'Apples' }));
	await waitFor(() => expect(action).toHaveBeenCalledTimes(2));

	expect(action.mock.calls.map(([payload]) => payload.value)).toEqual(['a', 'a']);
	expect(screen.getByRole('checkbox', { name: 'Apples' })).not.toBeChecked();
});

it('does not check an option whose value is a substring of the checked one', async () => {
	const { action } = renderCheckboxes([option('1', 'One'), option('12', 'Twelve')]);

	await userEvent.click(screen.getByRole('checkbox', { name: 'Twelve' }));
	await waitFor(() => expect(action).toHaveBeenCalledTimes(1));

	expect(screen.getByRole('checkbox', { name: 'Twelve' })).toBeChecked();
	expect(screen.getByRole('checkbox', { name: 'One' })).not.toBeChecked();
});
