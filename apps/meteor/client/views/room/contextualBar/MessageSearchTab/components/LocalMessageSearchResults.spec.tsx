import type { IMessage } from '@rocket.chat/core-typings';
import type { E2EESearchHit } from '@rocket.chat/desktop-api';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { E2EESearchContext } from '@rocket.chat/ui-contexts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { VirtuosoMockContext } from 'react-virtuoso';

import { expectListKeyboard } from '../../../../../../tests/mocks/utils/listContract';
import { setMessageJumpQueryStringParameter } from '../../../../../lib/utils/setMessageJumpQueryStringParameter';
import LocalMessageSearchResults from './LocalMessageSearchResults';

const mockLoadedMessages = new Map<string, Pick<IMessage, '_id' | 'u'>>();

const noStore = <T,>(value: T) => ({ get: () => value, subscribe: () => () => undefined });

const withVirtuoso = (children: ReactNode) => (
	<VirtuosoMockContext.Provider value={{ viewportHeight: 1000, itemHeight: 64 }}>{children}</VirtuosoMockContext.Provider>
);

const withLoadedMessages = (children: ReactNode) => (
	<E2EESearchContext.Provider
		value={{
			available: false,
			canIndexRoom: false,
			status: noStore('closed'),
			settings: noStore(undefined),
			progress: noStore(undefined),
			indexVersion: noStore(0),
			index: noStore(undefined),
			queryLoadedMessageAuthor: (id) => noStore(mockLoadedMessages.get(id)?.u),
			indexRoom: async () => false,
			openSettings: () => undefined,
			requestRoomCatchUp: () => undefined,
		}}
	>
		{children}
	</E2EESearchContext.Provider>
);

jest.mock('../../../../../lib/utils/setMessageJumpQueryStringParameter', () => ({
	setMessageJumpQueryStringParameter: jest.fn(),
}));

const hit = (overrides: Partial<E2EESearchHit> = {}): E2EESearchHit => ({
	id: 'm1',
	rid: 'r1',
	ts: Date.UTC(2026, 9, 26, 12),
	snippet: 'the <mark>needle</mark>',
	uid: 'u1',
	username: 'alice',
	...overrides,
});

const navigate = jest.fn();

const renderResults = (
	hits: E2EESearchHit[],
	{
		showUserAvatar = true,
		useRealName = false,
		onEndReached,
	}: { showUserAvatar?: boolean; useRealName?: boolean; onEndReached?: () => void } = {},
) =>
	render(<LocalMessageSearchResults id='results' hits={hits} showUserAvatar={showUserAvatar} onEndReached={onEndReached} />, {
		wrapper: mockAppRoot()
			.wrap(withLoadedMessages)
			.wrap(withVirtuoso)
			.withSetting('UI_Use_Real_Name', useRealName)
			.withRouter({
				navigate,
				getRouteName: () => 'group',
				getRouteParameters: () => ({ name: 'secret', tab: 'search' }),
				getSearchParameters: () => ({}),
			})
			.build(),
	});

afterEach(() => {
	mockLoadedMessages.clear();
	jest.clearAllMocks();
});

describe('LocalMessageSearchResults', () => {
	it('moves between hits with the arrow keys, as the other message lists do', async () => {
		render(
			<>
				<button type='button'>before</button>
				<LocalMessageSearchResults
					id='results'
					hits={[hit({ id: 'm1' }), hit({ id: 'm2', ts: Date.UTC(2026, 9, 26, 11) })]}
					showUserAvatar
				/>
				<button type='button'>after</button>
			</>,
			{ wrapper: mockAppRoot().wrap(withLoadedMessages).wrap(withVirtuoso).build() },
		);

		await expectListKeyboard(screen.getByRole('list'), screen.getAllByRole('button', { name: /needle/ })[0]);
	});

	it('shows the author name and avatar of each hit', () => {
		renderResults([hit({ uid: 'u1', username: 'alice' })]);

		expect(screen.getByText('alice')).toBeInTheDocument();
		expect(screen.getByRole('img', { hidden: true })).toHaveAttribute('data-username', 'alice');
	});

	it('shows the real name of the author when the client has the message and the workspace uses real names', () => {
		mockLoadedMessages.set('m1', { _id: 'm1', u: { _id: 'u1', username: 'alice', name: 'Alice Doe' } });

		renderResults([hit({ uid: 'u1', username: 'alice' })], { useRealName: true });

		expect(screen.getByText('Alice Doe')).toBeInTheDocument();
	});

	it('does not show the avatar when the user turned avatars off', () => {
		renderResults([hit({ uid: 'u1', username: 'alice' })], { showUserAvatar: false });

		expect(screen.getByText('alice')).toBeInTheDocument();
		expect(screen.queryByRole('img', { hidden: true })).not.toBeInTheDocument();
	});

	it('shows the caption and the file name of a file hit on separate lines, as the server result does', () => {
		renderResults([hit({ username: 'alice', snippet: 'Q3 <mark>budget</mark> draft\nbudget-2026.pdf' })]);

		const line = (text: string) => screen.getByText((_content, element) => element?.tagName === 'DIV' && element.textContent === text);

		expect(line('Q3 budget draft')).toBeInTheDocument();
		expect(line('budget-2026.pdf')).toBeInTheDocument();
		expect(screen.getByText('budget').tagName).toBe('MARK');
	});

	it('opens the thread of a thread reply and jumps to the reply', async () => {
		renderResults([hit({ id: 'reply1', tmid: 'main1', username: 'alice' })]);

		await userEvent.click(screen.getByText('needle'));

		expect(navigate).toHaveBeenCalledWith(
			{
				name: 'group',
				params: { rid: 'r1', name: 'secret', tab: 'thread', context: 'main1' },
				search: { msg: 'reply1' },
			},
			{ replace: false },
		);
		expect(setMessageJumpQueryStringParameter).not.toHaveBeenCalled();
	});

	it('jumps in the room to a message that is not in a thread, also when it is out of view', async () => {
		renderResults([hit({ id: 'm9', username: 'alice' })]);

		await userEvent.click(screen.getByText('needle'));

		expect(setMessageJumpQueryStringParameter).toHaveBeenCalledWith('m9');
		expect(navigate).not.toHaveBeenCalled();
	});

	describe('when the panel resizes', () => {
		const observers: { callback: () => void }[] = [];
		const { ResizeObserver: originalResizeObserver } = globalThis;

		beforeEach(() => {
			globalThis.ResizeObserver = jest.fn((callback: () => void) => {
				observers.push({ callback });
				return { observe: jest.fn(), unobserve: jest.fn(), disconnect: jest.fn() };
			}) as unknown as typeof ResizeObserver;
		});

		afterEach(() => {
			observers.splice(0);
			globalThis.ResizeObserver = originalResizeObserver;
			jest.restoreAllMocks();
		});

		it('loads the next hits when a resize leaves the list with nothing to scroll', () => {
			let clientHeight = 300;
			jest.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(1000);
			jest.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(() => clientHeight);
			const onEndReached = jest.fn();
			renderResults([hit()], { onEndReached });

			// The first observation reports the size that the render already checked.
			observers.at(-1)?.callback();
			expect(onEndReached).not.toHaveBeenCalled();

			clientHeight = 900;
			observers.at(-1)?.callback();
			expect(onEndReached).toHaveBeenCalledTimes(1);
		});
	});

	it('loads the next hits by itself again only after the list changed, so a page that added no hit loads no other one', () => {
		const first = jest.fn();
		const { rerender } = renderResults([hit({ id: 'm1' })], { onEndReached: first });
		expect(first).toHaveBeenCalledTimes(1);

		// While the next page loads, the panel has nothing more to load: the callback is gone, then comes back.
		rerender(<LocalMessageSearchResults id='results' hits={[hit({ id: 'm1' })]} showUserAvatar />);
		const second = jest.fn();
		rerender(<LocalMessageSearchResults id='results' hits={[hit({ id: 'm1' })]} showUserAvatar onEndReached={second} />);
		expect(second).not.toHaveBeenCalled();

		rerender(
			<LocalMessageSearchResults
				id='results'
				hits={[hit({ id: 'm1' }), hit({ id: 'm2', ts: Date.UTC(2026, 9, 26, 11) })]}
				showUserAvatar
				onEndReached={second}
			/>,
		);
		expect(second).toHaveBeenCalledTimes(1);
	});

	it('shows a button to load more when a page added no hit and the list cannot scroll', async () => {
		const first = jest.fn();
		const { rerender } = renderResults([hit({ id: 'm1' })], { onEndReached: first });
		rerender(<LocalMessageSearchResults id='results' hits={[hit({ id: 'm1' })]} showUserAvatar />);
		expect(screen.queryByRole('button', { name: 'Load_more' })).not.toBeInTheDocument();

		const second = jest.fn();
		rerender(<LocalMessageSearchResults id='results' hits={[hit({ id: 'm1' })]} showUserAvatar onEndReached={second} />);
		await userEvent.click(screen.getByRole('button', { name: 'Load_more' }));

		expect(second).toHaveBeenCalledTimes(1);

		// While the page loads, the button keeps its place and the focus.
		rerender(<LocalMessageSearchResults id='results' hits={[hit({ id: 'm1' })]} showUserAvatar loadingMore />);
		expect(screen.getByRole('button', { name: 'Load_more' })).toHaveFocus();
	});

	it('reaches the load-more button with Tab from the hits', async () => {
		const { rerender } = renderResults([hit({ id: 'm1' })], { onEndReached: jest.fn() });
		rerender(<LocalMessageSearchResults id='results' hits={[hit({ id: 'm1' })]} showUserAvatar />);
		rerender(<LocalMessageSearchResults id='results' hits={[hit({ id: 'm1' })]} showUserAvatar onEndReached={jest.fn()} />);

		await userEvent.tab();
		// The first Tab lands on the hit, the first stop of the page.
		expect(screen.getByRole('button', { name: 'Load_more' })).not.toHaveFocus();
		await userEvent.tab();

		expect(screen.getByRole('button', { name: 'Load_more' })).toHaveFocus();
	});

	it('opens the hit with the keyboard', async () => {
		renderResults([hit({ id: 'm9', username: 'alice' })]);

		await userEvent.tab();
		await userEvent.keyboard('{Enter}');

		expect(setMessageJumpQueryStringParameter).toHaveBeenCalledWith('m9');
	});
});
