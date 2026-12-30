import { composeStories } from '@storybook/react';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { axe } from 'jest-axe';

import * as stories from './PreferencesView.stories.js';

const composed = composeStories(stories);
const testCases = Object.values(composed).map((Story) => [Story.storyName || 'Story', Story]);

test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
	const { container } = render(<Story />);

	const results = await axe(container);
	expect(results).toHaveNoViolations();
});

describe('offline email suggestion', () => {
	const { Default } = composed;
	const { vm } = stories.Default.args;
	const action = 'Turn off offline email';

	it('offers the action for all push messages and email enabled by default', async () => {
		const user = userEvent.setup();
		render(<Default vm={{ ...vm, values: { ...vm.values, pushNotifications: 'all', emailNotificationMode: 'default' } }} />);
		await user.click(screen.getByRole('button', { name: 'Notifications' }));
		expect(screen.getByRole('button', { name: action })).toBeInTheDocument();
	});

	it('lets the user cancel or save the email change without changing push notifications', async () => {
		const user = userEvent.setup();
		const save = jest.fn();
		render(<Default vm={{ ...vm, save }} />);

		await user.click(screen.getByRole('button', { name: 'Notifications' }));
		await user.click(screen.getByRole('button', { name: action }));
		expect(screen.queryByText(action)).not.toBeInTheDocument();
		expect(save).not.toHaveBeenCalled();

		await user.click(screen.getByRole('button', { name: 'Cancel' }));
		await user.click(screen.getByRole('button', { name: action }));
		await user.click(screen.getByRole('button', { name: 'Save changes' }));
		await waitFor(() => expect(save).toHaveBeenCalledWith({ emailNotificationMode: 'nothing' }));
	});

	it.each([
		['push is off', { pushNotifications: 'nothing' }, {}],
		['email is off', { emailNotificationMode: 'nothing' }, {}],
		['push defaults to off', { pushNotifications: 'default' }, { defaultMobile: 'nothing' }],
		['email defaults to off', { emailNotificationMode: 'default' }, { userEmailMode: 'nothing' }],
		['email is locked', {}, { canChangeEmailNotification: false }],
	] as const)('hides the action when %s', async (_case, values, notifications) => {
		const user = userEvent.setup();
		render(<Default vm={{ ...vm, values: { ...vm.values, ...values }, notifications: { ...vm.notifications, ...notifications } }} />);
		await user.click(screen.getByRole('button', { name: 'Notifications' }));
		expect(screen.queryByText(action)).not.toBeInTheDocument();
	});
});
