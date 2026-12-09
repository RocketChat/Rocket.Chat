import { mockAppRoot } from '@rocket.chat/mock-providers';
import type * as UiKit from '@rocket.chat/ui-kit';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { UiKitContext } from '../contexts/UiKitContext';
import { contextualBarParser } from '../surfaces';

const tab = (blockId: string, text: string, selected = false): UiKit.ExperimentalTabElement => ({
	type: 'tab',
	appId: 'app',
	blockId,
	actionId: blockId,
	title: { type: 'plain_text', text },
	selected,
});

const blocks = [
	{
		type: 'tab_navigation',
		appId: 'app',
		blockId: 'tabs',
		tabs: [tab('first', 'First', true), tab('second', 'Second')],
	} as UiKit.ExperimentalTabNavigationBlock,
];

// The contextual bar wraps its blocks in a form whose submit handler closes the bar and sends a viewSubmit
const renderInContextualBarForm = () => {
	const updateState = jest.fn();
	const onSubmit = jest.fn((e: { preventDefault: () => void }) => e.preventDefault());

	render(
		<UiKitContext.Provider value={{ action: jest.fn(), updateState, values: {}, viewId: 'view' }}>
			<form method='post' action='#' onSubmit={onSubmit}>
				{contextualBarParser.render(blocks)}
			</form>
		</UiKitContext.Provider>,
		{ wrapper: mockAppRoot().build() },
	);

	return { updateState, onSubmit };
};

it('renders the tabs as non-submit buttons', () => {
	renderInContextualBarForm();

	for (const element of screen.getAllByRole('tab')) {
		expect(element).toHaveAttribute('type', 'button');
	}
});

it.each([
	['Second', 'second'],
	['First', 'first'],
])('does not submit the view when the %s tab is clicked', async (name, actionId) => {
	const { updateState, onSubmit } = renderInContextualBarForm();

	await userEvent.click(screen.getByRole('tab', { name }));

	expect(onSubmit).not.toHaveBeenCalled();
	expect(updateState).toHaveBeenCalledTimes(1);
	expect(updateState).toHaveBeenCalledWith(expect.objectContaining({ actionId, blockId: actionId, viewId: 'view' }), expect.anything());
});

it('selects the clicked tab', async () => {
	renderInContextualBarForm();

	await userEvent.click(screen.getByRole('tab', { name: 'Second' }));

	expect(screen.getByRole('tab', { name: 'Second' })).toHaveAttribute('aria-selected', 'true');
	expect(screen.getByRole('tab', { name: 'First' })).toHaveAttribute('aria-selected', 'false');
});
