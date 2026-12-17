import { mockAppRoot } from '@rocket.chat/mock-providers';
import { RoomToolboxContext } from '@rocket.chat/ui-contexts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import CallsContextualbarWithData from './CallsContextualbarWithData';
import type { CallsTab } from './callsToolboxTab';

let tabs: CallsTab[] = ['links', 'history'];
let isPending = false;

jest.mock('./useCallsTabs', () => ({
	useCallsTabs: () => ({ tabs, isPending }),
}));

jest.mock('../ConferenceLinks/ConferenceLinkListWithData', () => ({
	__esModule: true,
	default: () => <p>links content</p>,
}));

jest.mock('../VideoConfList', () => ({
	__esModule: true,
	default: () => <p>history content</p>,
}));

const renderPanel = (context?: string) => {
	const openTab = jest.fn();
	const closeTab = jest.fn();

	const view = render(
		<RoomToolboxContext.Provider value={{ actions: [], context, openTab, closeTab }}>
			<CallsContextualbarWithData />
		</RoomToolboxContext.Provider>,
		{ wrapper: mockAppRoot().build() },
	);

	return { ...view, openTab, closeTab };
};

beforeEach(() => {
	tabs = ['links', 'history'];
	isPending = false;
});

it.each([
	['links', 'Links', 'links content'],
	['history', 'History', 'history content'],
] as const)('opens on the %s tab when its address asks for it', (context, tabName, content) => {
	renderPanel(context);

	expect(screen.getByRole('tab', { name: tabName })).toHaveAttribute('aria-selected', 'true');
	expect(screen.getByText(content)).toBeInTheDocument();
});

it.each([undefined, 'unknown'])('opens on the first tab when its address asks for none it has (%s)', (context) => {
	renderPanel(context);

	expect(screen.getByRole('tab', { name: 'Links' })).toHaveAttribute('aria-selected', 'true');
	expect(screen.getByText('links content')).toBeInTheDocument();
});

it('shows the only tab the room has, without tabs to choose from, whatever its address asks for', () => {
	tabs = ['history'];

	renderPanel('links');

	expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
	expect(screen.getByText('history content')).toBeInTheDocument();
	expect(screen.queryByText('links content')).not.toBeInTheDocument();
});

it('moves to another tab through the room toolbox, so the address follows', async () => {
	const { openTab } = renderPanel('links');

	await userEvent.click(screen.getByRole('tab', { name: 'History' }));

	expect(openTab).toHaveBeenCalledWith('calls', 'history');
});

it('closes through the room toolbox', async () => {
	const { closeTab } = renderPanel('links');

	await userEvent.click(screen.getByRole('button', { name: 'Close' }));

	expect(closeTab).toHaveBeenCalled();
});

it('shows nothing in a room that has no tab to offer', () => {
	tabs = [];

	const { container } = renderPanel('history');

	expect(container).toBeEmptyDOMElement();
});

it('shows a skeleton, and keeps the tab its address asks for, while the tabs are being worked out', () => {
	tabs = ['history'];
	isPending = true;

	const { rerender, openTab } = renderPanel('links');

	expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
	expect(screen.queryByText('history content')).not.toBeInTheDocument();

	tabs = ['links', 'history'];
	isPending = false;
	rerender(
		<RoomToolboxContext.Provider value={{ actions: [], context: 'links', openTab, closeTab: jest.fn() }}>
			<CallsContextualbarWithData />
		</RoomToolboxContext.Provider>,
	);

	expect(screen.getByRole('tab', { name: 'Links' })).toHaveAttribute('aria-selected', 'true');
	expect(screen.getByText('links content')).toBeInTheDocument();
});
