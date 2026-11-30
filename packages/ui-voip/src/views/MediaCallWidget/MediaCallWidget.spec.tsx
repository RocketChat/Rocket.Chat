import { mockAppRoot } from '@rocket.chat/mock-providers';
import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';

import MediaCallWidget from './MediaCallWidget';
import * as stories from './MediaCallWidget.stories';
import MockedMediaCallProvider from '../../providers/MockedMediaCallProvider';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
	const { container } = render(<Story />, { wrapper: mockAppRoot().build() });

	const results = await axe(container);
	expect(results).toHaveNoViolations();
});

describe('encrypted notice', () => {
	const { NewCall, IncomingCall, OutgoingCall, OngoingCallDisabledAllFeatures, OngoingCallDisabledAllButScreenshare } =
		composeStories(stories);
	const wrapper = mockAppRoot().withTranslations('en', 'core', { Encrypted: 'Encrypted' }).build();

	it.each([
		['incoming', IncomingCall],
		['outgoing', OutgoingCall],
		['ongoing', OngoingCallDisabledAllFeatures],
		['ongoing screen-sharing', OngoingCallDisabledAllButScreenshare],
	])('is shown on an %s call', (_name, Story) => {
		render(<Story />, { wrapper });

		expect(screen.getByText('Encrypted')).toBeInTheDocument();
	});

	it('is not shown before a call exists', () => {
		render(<NewCall />, { wrapper });

		expect(screen.queryByText('Encrypted')).not.toBeInTheDocument();
	});
});

describe('visibility of an unconfirmed call', () => {
	it('stays hidden while the call is not confirmed and the widget is closed', () => {
		const { container } = render(
			<MockedMediaCallProvider state='calling' confirmed={false} instanceProps={{ targetWidgetVisibility: 'closed' }}>
				<MediaCallWidget />
			</MockedMediaCallProvider>,
			{ wrapper: mockAppRoot().build() },
		);

		expect(container).toBeEmptyDOMElement();
	});

	it('renders once the call is confirmed', () => {
		const { container } = render(
			<MockedMediaCallProvider state='calling' confirmed instanceProps={{ targetWidgetVisibility: 'closed' }}>
				<MediaCallWidget />
			</MockedMediaCallProvider>,
			{ wrapper: mockAppRoot().build() },
		);

		expect(container).not.toBeEmptyDOMElement();
	});
});
