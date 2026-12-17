import { mockAppRoot } from '@rocket.chat/mock-providers';
import { HeaderToolbar, HeaderToolbarAction } from '@rocket.chat/ui-client';
import { composeStories } from '@storybook/react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TFunction } from 'i18next';
import { axe } from 'jest-axe';

import type { BuildVideoCallMenuItemsInput } from './buildVideoCallMenuItems';
import { buildVideoCallMenuItems } from './buildVideoCallMenuItems';
import VideoCallMenu from './VideoCallMenu';
import * as stories from './VideoCallMenu.stories';

const menuItemsNamed = (names: readonly string[]) => names.map((name) => screen.getByRole('menuitem', { name }));

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story] as const);

const t = ((key: string) => key) as unknown as TFunction;

const showMenu = (input: Partial<Omit<BuildVideoCallMenuItemsInput, 'onStart' | 'onOpenTab' | 't'>> = {}) => {
	const handlers = { onStart: jest.fn(), onOpenTab: jest.fn() };
	const { canStart = true } = input;

	render(
		<VideoCallMenu
			title='Video_call'
			className='video-call-menu'
			onStart={canStart ? handlers.onStart : undefined}
			items={buildVideoCallMenuItems({ canStart: true, tabs: ['links', 'history'], ...input, ...handlers, t })}
		/>,
		{ wrapper: mockAppRoot().build() },
	);

	return handlers;
};

/** Opens the menu from its own trigger, or from the whole button where there is no start to split it from. */
const openMenu = async () => {
	await userEvent.click(screen.queryByRole('button', { name: 'Video_call_options' }) ?? screen.getByRole('button', { name: 'Video_call' }));
	return screen.findByRole('menu');
};

describe('VideoCallMenu', () => {
	// Played first: a story with a `play` is the open menu it leaves behind, which is what the audit has to see.
	test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
		const { baseElement, container } = render(<Story />, { wrapper: mockAppRoot().build() });
		await Story.play?.({ canvasElement: container });

		// `region` off: the button is rendered on its own here; in the product it sits in the room header's toolbar.
		// `aria-allowed-role` off: Fuselage draws every menu item as a `label` with `role='menuitem'`.
		const results = await axe(baseElement, { rules: { 'region': { enabled: false }, 'aria-allowed-role': { enabled: false } } });
		expect(results).toHaveNoViolations();
	});

	it('renders a group named by the title, holding the start and the trigger of its menu, and no menu until it is opened', () => {
		showMenu();

		const group = screen.getByRole('group', { name: 'Video_call' });
		expect(group).toHaveClass('video-call-menu');
		expect(within(group).getAllByRole('button')).toEqual([
			screen.getByRole('button', { name: 'Video_call' }),
			screen.getByRole('button', { name: 'Video_call_options' }),
		]);
		expect(screen.queryByRole('menu')).not.toBeInTheDocument();
	});

	it('starts a call from the button itself, without opening the menu', async () => {
		const handlers = showMenu();

		await userEvent.click(screen.getByRole('button', { name: 'Video_call' }));

		expect(handlers.onStart).toHaveBeenCalledTimes(1);
		expect(handlers.onOpenTab).not.toHaveBeenCalled();
		expect(screen.queryByRole('menu')).not.toBeInTheDocument();
	});

	describe('for someone who may not start', () => {
		it('renders one header toolbar button that opens the menu', async () => {
			showMenu({ canStart: false });

			expect(screen.queryByRole('group')).not.toBeInTheDocument();
			expect(screen.getByRole('button', { name: 'Video_call' })).toHaveClass('video-call-menu');

			await openMenu();
			expect(screen.getAllByRole('menuitem')).toEqual(menuItemsNamed(['Conference_links', 'History']));
		});

		// The button replaces a plain header action, so it has to sit in the toolbar as one of them.
		it('looks like its sibling header actions', () => {
			render(
				<HeaderToolbar aria-label='Room actions'>
					<HeaderToolbarAction icon='video' title='Sibling' />
					<VideoCallMenu
						title='Video_call'
						items={buildVideoCallMenuItems({ canStart: false, tabs: ['history'], onStart: jest.fn(), onOpenTab: jest.fn(), t })}
					/>
				</HeaderToolbar>,
				{ wrapper: mockAppRoot().build() },
			);

			const sibling = screen.getByRole('button', { name: 'Sibling' });
			const menu = screen.getByRole('button', { name: 'Video_call' });
			expect(menu.className).toBe(sibling.className);
		});
	});

	it('offers starting a call, then the links, then the history', async () => {
		showMenu();
		await openMenu();

		expect(screen.getAllByRole('menuitem')).toEqual(menuItemsNamed(['Start_new', 'Conference_links', 'History']));
	});

	it.each([
		['Conference_links', 'links'],
		['History', 'history'],
	] as const)('opens the tab of the calls panel that %s names', async (name, tab) => {
		const handlers = showMenu();
		await openMenu();

		await userEvent.click(screen.getByRole('menuitem', { name }));

		expect(handlers.onOpenTab).toHaveBeenCalledTimes(1);
		expect(handlers.onOpenTab).toHaveBeenCalledWith(tab);
		expect(handlers.onStart).not.toHaveBeenCalled();
		await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
	});

	it('starts a call from Start new', async () => {
		const handlers = showMenu();
		await openMenu();

		await userEvent.click(screen.getByRole('menuitem', { name: 'Start_new' }));

		expect(handlers.onStart).toHaveBeenCalledTimes(1);
		expect(handlers.onOpenTab).not.toHaveBeenCalled();
	});

	it('offers only the tabs the room has', async () => {
		showMenu({ tabs: ['history'] });
		await openMenu();

		expect(screen.getAllByRole('menuitem')).toEqual(menuItemsNamed(['Start_new', 'History']));
	});
});
