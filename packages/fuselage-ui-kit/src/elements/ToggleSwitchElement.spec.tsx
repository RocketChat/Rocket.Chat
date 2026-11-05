import { MockedServerContext } from '@rocket.chat/mock-providers';
import type * as UiKit from '@rocket.chat/ui-kit';
import { BlockContext } from '@rocket.chat/ui-kit';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';

import { UiKitContext } from '../contexts/UiKitContext.js';
import { messageParser } from '../surfaces/index.js';
import ToggleSwitchElement from './ToggleSwitchElement.js';

it('keeps every switched-on option on when there is no initial selection', async () => {
	const action = jest.fn();
	const block: UiKit.ToggleSwitchElement = {
		type: 'toggle_switch',
		appId: 'test',
		blockId: 'test',
		actionId: 'test',
		options: ['a', 'b', 'c'].map((value) => ({ value, text: { type: 'plain_text', text: value } })),
		dispatchActionConfig: ['on_item_selected'],
	};

	render(
		<MockedServerContext>
			<UiKitContext.Provider value={{ action, values: {} }}>
				<ToggleSwitchElement index={0} block={block} context={BlockContext.FORM} surfaceRenderer={messageParser} />
			</UiKitContext.Provider>
		</MockedServerContext>,
	);

	const [first, second, third] = screen.getAllByRole('checkbox');

	await userEvent.click(first);
	await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
	await userEvent.click(second);
	await waitFor(() => expect(action).toHaveBeenCalledTimes(2));

	expect(action.mock.calls.map(([payload]) => payload.value)).toEqual(['a', 'b']);
	expect(first).toBeChecked();
	expect(second).toBeChecked();
	expect(third).not.toBeChecked();
});
