import nameToCharacterMapping from '@rocket.chat/icons';
import { composeStories } from '@storybook/react';
import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { withResizeObserverMock } from '../../../mocks/withResizeObserverMock.js';
import { render } from '../../testing.js';
import * as stories from './Menu.stories.js';

withResizeObserverMock();

const { Simple, Complex, WithSections, WithSubmenu, WithRichSubmenuTrigger, WithRadioSubmenu, WithItemParts, WithItemAliases } =
	composeStories(stories);

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

describe('[Menu Component]', () => {
	test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
		const { container } = render(<Story />);

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});

	describe('Interaction', () => {
		it('should display all menu items when opened', async () => {
			render(<Simple {...Simple.args} />);

			const button = screen.getByRole('button');
			await userEvent.click(button);

			await waitFor(() => {
				expect(screen.getByRole('menuitem', { name: 'Profile' })).toBeInTheDocument();
				expect(screen.getByRole('menuitem', { name: 'Chats' })).toBeInTheDocument();
				expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeInTheDocument();
			});
		});

		it('should display menu items with icons', async () => {
			render(<Complex {...Complex.args} />);

			const button = screen.getByRole('button');
			await userEvent.click(button);

			const menuitem = screen.getByRole('menuitem', { name: 'Profile' });
			expect(menuitem).toBeInTheDocument();

			await waitFor(() => {
				expect(within(menuitem).getByText(nameToCharacterMapping.user, { selector: 'i' })).toBeInTheDocument();
			});
		});

		it('should display menu sections with titles', async () => {
			render(<WithSections {...WithSections.args} />);

			const button = screen.getByRole('button');
			await userEvent.click(button);

			await waitFor(() => {
				expect(screen.getByRole('group', { name: 'Styles' })).toBeInTheDocument();
				expect(screen.getByRole('menuitem', { name: 'Bold' })).toBeInTheDocument();
				expect(screen.getByRole('menuitem', { name: 'Underline' })).toBeInTheDocument();
			});
		});

		it('should close menu when clicked twice', async () => {
			render(<Simple {...Simple.args} />);

			const button = screen.getByRole('button');
			await userEvent.click(button);

			await waitFor(() => {
				expect(screen.getByRole('menuitem', { name: 'Profile' })).toBeInTheDocument();
			});

			await userEvent.click(button);

			expect(screen.queryByRole('menuitem', { name: 'Profile' })).not.toBeInTheDocument();
		});

		it('should close menu when clicking outside', async () => {
			render(<Simple {...Simple.args} />);

			const button = screen.getByRole('button');
			await userEvent.click(button);

			await waitFor(() => {
				expect(screen.getByRole('menuitem', { name: 'Profile' })).toBeInTheDocument();
			});

			await userEvent.click(document.body);

			expect(screen.queryByRole('menuitem', { name: 'Profile' })).not.toBeInTheDocument();
		});

		it('should close menu when selecting a menu item', async () => {
			render(<Simple {...Simple.args} />);

			const button = screen.getByRole('button');
			await userEvent.click(button);

			await waitFor(() => {
				expect(screen.getByRole('menuitem', { name: 'Profile' })).toBeInTheDocument();
			});

			const profileItem = screen.getByRole('menuitem', { name: 'Profile' });
			await userEvent.click(profileItem);

			expect(screen.queryByRole('menuitem', { name: 'Profile' })).not.toBeInTheDocument();
		});
	});

	describe('Item parts', () => {
		it('should render menu items and submenu triggers as Item rows', async () => {
			render(<WithItemParts {...WithItemParts.args} />);

			await userEvent.click(screen.getByRole('button'));

			const items = await screen.findAllByRole('menuitem');
			expect(items).toHaveLength(4);
			items.forEach((item) => expect(item).toHaveClass('rcx-item'));
		});

		it('should render the MenuItem* aliases as Item slots named by their content', async () => {
			render(<WithItemAliases {...WithItemAliases.args} />);

			await userEvent.click(screen.getByRole('button'));

			const notifications = await screen.findByRole('menuitem', {
				name: 'Notifications',
			});
			// oxlint-disable-next-line testing-library/no-node-access -- asserts the order of slot wrappers that have no role, label or text of their own
			const slots = Array.from(notifications.children).map((child) => child.className);
			expect(slots).toEqual([
				expect.stringContaining('rcx-item__icon'),
				expect.stringContaining('rcx-item__content'),
				expect.stringContaining('rcx-item__actions'),
			]);
			// oxlint-disable-next-line testing-library/no-node-access -- the empty `MenuItemColumn` has no role, label or text
			expect(screen.getByRole('menuitem', { name: 'Logout' }).firstElementChild).toHaveClass('rcx-item__media', 'rcx-option__column');
		});

		it('should name a menu item by its title and describe it with its labelled ItemIcon', async () => {
			render(<WithItemParts {...WithItemParts.args} />);

			await userEvent.click(screen.getByRole('button'));

			const online = await screen.findByRole('menuitem', { name: 'Online' });
			const icon = screen.getByRole('img', { name: 'Selected' });
			expect(online).toHaveAttribute('aria-describedby', icon.id);
			expect(screen.getByRole('menuitem', { name: 'Away' })).not.toHaveAttribute('aria-describedby');
		});

		it('should show the focus ring only for keyboard focus', async () => {
			const user = userEvent.setup();
			render(<WithItemParts {...WithItemParts.args} />);

			await user.click(screen.getByRole('button'));

			const away = await screen.findByRole('menuitem', { name: 'Away' });
			await user.hover(away);
			await waitFor(() => expect(away).toHaveClass('rcx-item--focused'));
			expect(away).not.toHaveClass('rcx-item--focus-visible');

			await user.keyboard('{ArrowDown}');
			const notifications = screen.getByRole('menuitem', {
				name: 'Notifications',
			});
			await waitFor(() => expect(notifications).toHaveClass('rcx-item--focus-visible'));
		});

		it('should name each section group by its title', async () => {
			render(<WithItemParts {...WithItemParts.args} />);

			await userEvent.click(screen.getByRole('button'));

			expect(await screen.findByRole('group', { name: 'Status' })).toBeInTheDocument();
			expect(screen.getByRole('group', { name: 'Preferences' })).toBeInTheDocument();
		});
	});

	describe('Submenu', () => {
		it('should mark a title-based submenu trigger with aria-haspopup', async () => {
			render(<WithSubmenu {...WithSubmenu.args} />);

			await userEvent.click(screen.getByRole('button'));

			const trigger = await screen.findByRole('menuitem', { name: 'Share' });
			expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
			expect(trigger).toHaveAttribute('aria-expanded', 'false');

			// sibling leaf items stay regular menu items
			expect(screen.getByRole('menuitem', { name: 'Profile' })).not.toHaveAttribute('aria-haspopup');
		});

		it('should build a rich MenuSubmenuTrigger from its first child and mark it as a submenu', async () => {
			render(<WithRichSubmenuTrigger {...WithRichSubmenuTrigger.args} />);

			await userEvent.click(screen.getByRole('button'));

			// the first child of MenuSubmenuTrigger becomes the trigger, rendered with
			// its rich content (icon) and flagged as opening a submenu...
			const triggers = (await screen.findAllByRole('menuitem')).filter((item) => item.getAttribute('aria-haspopup') === 'menu');
			expect(triggers).toHaveLength(1);
			const [trigger] = triggers;
			expect(trigger).toHaveTextContent('Move to');
			expect(within(trigger).getByText(nameToCharacterMapping.folder, { selector: 'i' })).toBeInTheDocument();

			// ...while the remaining children are NOT rendered as items of the parent menu
			expect(screen.queryByRole('menuitem', { name: 'Inbox' })).not.toBeInTheDocument();
		});

		it('should render the items of a single-selection submenu as radio items checked from selectedKeys', async () => {
			const onAction = jest.fn();
			render(<WithRadioSubmenu {...WithRadioSubmenu.args} onAction={onAction} />);

			await userEvent.click(screen.getByRole('button'));
			await userEvent.click(await screen.findByRole('menuitem', { name: 'Sort by' }));

			const submenu = (await screen.findAllByRole('menu'))[1];
			expect(submenu).toBeInTheDocument();
			expect(within(submenu).getByRole('menuitemradio', { name: 'Name' })).toHaveAttribute('aria-checked', 'true');
			expect(within(submenu).getByRole('menuitemradio', { name: 'Activity' })).toHaveAttribute('aria-checked', 'false');
			expect(within(submenu).getByRole('menuitemradio', { name: 'Size' })).toHaveAttribute('aria-checked', 'false');
			// the parent menu's items keep their own role
			expect(screen.getByRole('menuitem', { name: 'Rename' })).toBeInTheDocument();

			await userEvent.click(screen.getByRole('menuitemradio', { name: 'Activity' }));
			expect(onAction).toHaveBeenCalledWith('activity');
		});

		it('should disable the submenu items named by the trigger disabledKeys', async () => {
			const onAction = jest.fn();
			render(<WithRadioSubmenu {...WithRadioSubmenu.args} onAction={onAction} />);

			await userEvent.click(screen.getByRole('button'));
			await userEvent.click(await screen.findByRole('menuitem', { name: 'Sort by' }));

			const size = await screen.findByRole('menuitemradio', { name: 'Size' });
			expect(size).toHaveAttribute('aria-disabled', 'true');
			expect(screen.getByRole('menuitemradio', { name: 'Activity' })).not.toHaveAttribute('aria-disabled');

			await userEvent.click(size);
			expect(onAction).not.toHaveBeenCalled();
		});

		it('should close nested submenus one level at a time when navigating back, keeping the root open', async () => {
			const user = userEvent.setup();
			render(<WithRichSubmenuTrigger {...WithRichSubmenuTrigger.args} />);

			await user.click(screen.getByRole('button'));
			expect(await screen.findByRole('menuitem', { name: 'New' })).toBeInTheDocument();

			// open the first level submenu ("Move to") then the nested one ("Teams")
			await user.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}');
			expect(await screen.findByText('Inbox')).toBeInTheDocument();
			await user.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}');
			expect(await screen.findByText('Design')).toBeInTheDocument();

			// going back closes only the nested submenu — level 1 and the root survive
			await user.keyboard('{ArrowLeft}');
			await waitFor(() => expect(screen.queryByText('Design')).not.toBeInTheDocument());
			expect(screen.getByText('Inbox')).toBeInTheDocument();
			expect(screen.getByText('New')).toBeInTheDocument();

			// going back again closes level 1 — the root menu is still open
			await user.keyboard('{ArrowLeft}');
			await waitFor(() => expect(screen.queryByText('Inbox')).not.toBeInTheDocument());
			expect(screen.getByText('New')).toBeInTheDocument();
		});

		it('should close the latest open submenu on Escape, one level at a time, keeping ancestors open', async () => {
			const user = userEvent.setup();
			render(<WithRichSubmenuTrigger {...WithRichSubmenuTrigger.args} />);

			await user.click(screen.getByRole('button'));
			expect(await screen.findByRole('menuitem', { name: 'New' })).toBeInTheDocument();

			// open the first level submenu ("Move to") then the nested one ("Teams")
			await user.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}');
			expect(await screen.findByText('Inbox')).toBeInTheDocument();
			await user.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}');
			expect(await screen.findByText('Design')).toBeInTheDocument();

			// Escape closes only the nested submenu — level 1 and the root survive
			await user.keyboard('{Escape}');
			await waitFor(() => expect(screen.queryByText('Design')).not.toBeInTheDocument());
			expect(screen.getByText('Inbox')).toBeInTheDocument();
			expect(screen.getByText('New')).toBeInTheDocument();

			// Escape again closes level 1 — the root menu is still open
			await user.keyboard('{Escape}');
			await waitFor(() => expect(screen.queryByText('Inbox')).not.toBeInTheDocument());
			expect(screen.getByText('New')).toBeInTheDocument();

			// a final Escape closes the root menu
			await user.keyboard('{Escape}');
			await waitFor(() => expect(screen.queryByText('New')).not.toBeInTheDocument());
		});

		it('should close a hover-opened submenu on Escape without closing the root menu', async () => {
			const user = userEvent.setup();
			render(<WithRichSubmenuTrigger {...WithRichSubmenuTrigger.args} />);

			await user.click(screen.getByRole('button'));

			// open the submenu by hovering its trigger — focus stays on the trigger
			await user.hover(await screen.findByRole('menuitem', { name: 'Move to…' }));
			expect(await screen.findByText('Inbox')).toBeInTheDocument();

			// Escape closes only the submenu — the root menu stays open
			await user.keyboard('{Escape}');
			await waitFor(() => expect(screen.queryByText('Inbox')).not.toBeInTheDocument());
			expect(screen.getByText('New')).toBeInTheDocument();

			// a second Escape closes the root menu
			await user.keyboard('{Escape}');
			await waitFor(() => expect(screen.queryByText('New')).not.toBeInTheDocument());
		});

		it('should close the entire menu when interacting outside while a submenu is open', async () => {
			const user = userEvent.setup();
			render(
				<div>
					{/* a non-focusable target: closing must not depend on a blur event */}
					<div data-testid='outside'>outside</div>
					<WithRichSubmenuTrigger {...WithRichSubmenuTrigger.args} />
				</div>,
			);

			await user.click(screen.getByRole('button'));
			expect(await screen.findByRole('menuitem', { name: 'New' })).toBeInTheDocument();

			// open a submenu so it becomes the topmost overlay
			await user.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}');
			expect(await screen.findByText('Inbox')).toBeInTheDocument();

			await user.click(screen.getByTestId('outside'));

			// both the submenu and the root menu close
			await waitFor(() => expect(screen.queryByText('Inbox')).not.toBeInTheDocument());
			expect(screen.queryByText('New')).not.toBeInTheDocument();
		});
	});

	describe('Sizing', () => {
		it('should apply small size by default', () => {
			render(<Simple {...Simple.args} />);

			const button = screen.getByRole('button');
			expect(button).toHaveClass('rcx-button--small-square');
		});

		it.each(['large', 'medium', 'small', 'tiny', 'mini'] as const)('should size the trigger %s', (size) => {
			render(<Simple {...Simple.args} size={size} />);

			expect(screen.getByRole('button')).toHaveClass(`rcx-button--${size}-square`);
		});

		it('should pass the size to a custom trigger', () => {
			const trigger = jest.fn((_props: Record<string, unknown>) => <button type='button' aria-label='trigger' />);
			render(<Simple {...Simple.args} is={trigger} size='tiny' />);

			expect(trigger.mock.calls[0][0]).toMatchObject({ size: 'tiny' });
			expect(trigger.mock.calls[0][0]).not.toHaveProperty('small');
		});
	});
});
