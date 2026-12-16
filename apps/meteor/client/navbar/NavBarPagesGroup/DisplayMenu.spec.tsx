import type { ISidebarCategory } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { usePersistCategoriesMutation } from '../../sidebar/categories/hooks/usePersistCategoriesMutation';
import { useUserSidebarCategories } from '../../sidebar/categories/hooks/useUserSidebarCategories';
import { useLiftedActivityFilters } from '../../sidebar/hooks/useLiftedActivityFilters';
import DisplayMenu from './DisplayMenu';

jest.mock('../../sidebar/categories/hooks/usePersistCategoriesMutation', () => ({
	usePersistCategoriesMutation: jest.fn(),
}));

jest.mock('../../sidebar/categories/hooks/useUserSidebarCategories', () => ({
	useUserSidebarCategories: jest.fn(),
}));

const mutate = jest.fn();

const STATIC_GROUPS = ['Favorites', 'Teams', 'Discussions', 'Channels', 'Direct_Messages', 'Conversations'];

const withCategories = (rawCategories: ISidebarCategory[]) =>
	jest
		.mocked(useUserSidebarCategories)
		.mockReturnValue({ rawCategories, customCategories: rawCategories.filter((entry) => !entry.default) });

const appRoot = (sidebarShowUnread = false) =>
	mockAppRoot()
		.withJohnDoe()
		.withUserPreference('sidebarShowUnread', sidebarShowUnread)
		.withTranslations('en', 'core', {
			Display: 'Display',
			Sort_By: 'Sort by',
			Group_by: 'Group by',
			Activity: 'Activity',
			Name: 'Name',
			Unread: 'Unread',
			Favorites: 'Favorites',
			Types: 'Types',
			All_groups: 'All groups',
			Filter: 'Filter',
			All: 'All',
			Last_24_hours: 'Last 24 hours',
			Last_7_days: 'Last 7 days',
			Last_14_days: 'Last 14 days',
			Last_30_days: 'Last 30 days',
			Unreads: 'Unreads',
			Always_display: 'Always display',
			Keep_on_top: 'Keep on top',
			Disabled_by_unread_group_see_display_options: 'Disabled by unread group, see display options',
		})
		.build();

beforeEach(() => {
	localStorage.clear();
	mutate.mockClear();
	jest.mocked(usePersistCategoriesMutation).mockReturnValue({ mutate } as any);
	withCategories(STATIC_GROUPS.map((id) => ({ _id: id, name: id, default: true })));
	withStoredFilters(Object.fromEntries(STATIC_GROUPS.map((id) => [id, 168])));
	useLiftedActivityFilters.setState({ liftedFilters: {} });
});

const openMenu = async (sidebarShowUnread = false) => {
	render(<DisplayMenu />, { wrapper: appRoot(sidebarShowUnread) });
	await userEvent.click(await screen.findByRole('button', { name: 'Display' }));
	return screen.findByRole('menu');
};

const openAllGroups = async (sidebarShowUnread = false) => {
	await openMenu(sidebarShowUnread);
	await userEvent.click(await screen.findByRole('menuitem', { name: /All groups/ }));
	expect(await screen.findByRole('menuitemcheckbox', { name: 'All' })).toBeInTheDocument();
};

// UI-PREVIEW ONLY: the activity filters live in localStorage, under the key fuselage-hooks derives for John Doe.
const STORAGE_KEY = 'fuselage-localStorage-sidebarActivityFilters-john.doe';
const storedFilters = (): Record<string, number> => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
const withStoredFilters = (filters: Record<string, number>) => localStorage.setItem(STORAGE_KEY, JSON.stringify(filters));

describe('the Display menu', () => {
	it('checks the window every group shares and the toggles that are on everywhere', async () => {
		withCategories(STATIC_GROUPS.map((id) => ({ _id: id, name: id, default: true, keepUnreadsOnTop: true })));

		await openAllGroups();

		expect(screen.getByRole('menuitemcheckbox', { name: 'Last 7 days' })).toHaveAttribute('aria-checked', 'true');
		expect(screen.getByRole('menuitemcheckbox', { name: 'All' })).toHaveAttribute('aria-checked', 'false');
		expect(screen.getByRole('menuitemcheckbox', { name: 'Always display' })).toHaveAttribute('aria-checked', 'false');
		expect(screen.getByRole('menuitemcheckbox', { name: 'Keep on top' })).toHaveAttribute('aria-checked', 'true');

		// Only the submenu is checked: the root menu's radio and checkbox addons predate this change.
		// `aria-allowed-role` and `region`: Fuselage renders a menu item as a label and the menu as a section.
		const menus = screen.getAllByRole('menu');
		expect(
			await axe(menus[menus.length - 1], { rules: { 'aria-allowed-role': { enabled: false }, 'region': { enabled: false } } }),
		).toHaveNoViolations();
	});

	it('checks nothing for a setting the groups disagree on', async () => {
		withStoredFilters({ Channels: 168, Teams: 24 });

		await openAllGroups();

		for (const name of ['All', 'Last 24 hours', 'Last 7 days', 'Last 14 days', 'Last 30 days']) {
			expect(screen.getByRole('menuitemcheckbox', { name })).toHaveAttribute('aria-checked', 'false');
		}
	});

	it('writes the chosen window to every group', async () => {
		await openAllGroups();

		await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Last 30 days' }));

		// UI-PREVIEW ONLY: the windows go to localStorage, not to the preference.
		expect(mutate).not.toHaveBeenCalled();
		expect(storedFilters()).toEqual(Object.fromEntries(STATIC_GROUPS.map((id) => [id, 720])));
	});

	it('drops the lifts of every group it writes to, even when the window does not change', async () => {
		useLiftedActivityFilters.setState({ liftedFilters: { Channels: 168, Teams: 24, Custom: 24 } });
		await openAllGroups();

		await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Last 7 days' }));

		expect(useLiftedActivityFilters.getState().liftedFilters).toEqual({ Custom: 24 });
	});

	it('disables the unread toggles while the Unread group is on', async () => {
		await openAllGroups(true);

		const alwaysDisplay = screen.getByRole('menuitemcheckbox', { name: 'Always display' });
		expect(alwaysDisplay).toHaveAttribute('aria-disabled', 'true');
		expect(screen.getByRole('menuitemcheckbox', { name: 'Keep on top' })).toHaveAttribute('aria-disabled', 'true');
		expect(screen.getByRole('menuitemcheckbox', { name: 'Last 7 days' })).not.toHaveAttribute('aria-disabled');

		await userEvent.click(alwaysDisplay);

		expect(mutate).not.toHaveBeenCalled();
	});
});
