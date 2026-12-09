import nameToCharacterMapping from '@rocket.chat/icons';
import { composeStories } from '@storybook/react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { Menu, MenuItem, MenuSection } from '.';
import * as stories from './Menu.stories';
import { withResizeObserverMock } from '../../../mocks/withResizeObserverMock';
import { render } from '../../testing';

withResizeObserverMock();

const { Simple, Complex, WithSections, WithSubmenu, WithRichSubmenuTrigger, WithItemParts, WithItemAliases, WithSectionSelectionModes } =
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

	describe('Section selection', () => {
		const openMenu = async (user: ReturnType<typeof userEvent.setup>) => {
			await user.click(screen.getByRole('button'));
			expect(await screen.findByRole('menu')).toBeInTheDocument();
		};

		it('should read the rows of a section by its own selection mode, apart from the menu', async () => {
			const user = userEvent.setup();
			render(<WithSectionSelectionModes />);

			await openMenu(user);

			expect(screen.getByRole('menuitemradio', { name: 'Front camera' })).toHaveAttribute('aria-checked', 'true');
			expect(screen.getByRole('menuitemradio', { name: 'Back camera' })).toHaveAttribute('aria-checked', 'false');
			expect(screen.getByRole('menuitemcheckbox', { name: 'Blur background' })).toHaveAttribute('aria-checked', 'true');
			expect(screen.getByRole('menuitemcheckbox', { name: 'Mirror video' })).toHaveAttribute('aria-checked', 'false');
			expect(screen.getByRole('menuitem', { name: 'Settings' })).not.toHaveAttribute('aria-checked');
		});

		it('should keep following the menu in a section without a selection mode of its own', async () => {
			const user = userEvent.setup();
			render(
				<Menu title='Follows the menu' selectionMode='multiple' selectedKeys={['bold']}>
					<MenuSection title='Styles'>
						<MenuItem key='bold'>Bold</MenuItem>
						<MenuItem key='italic'>Italic</MenuItem>
					</MenuSection>
				</Menu>,
			);

			await openMenu(user);

			expect(screen.getByRole('menuitemcheckbox', { name: 'Bold' })).toHaveAttribute('aria-checked', 'true');
			expect(screen.getByRole('menuitemcheckbox', { name: 'Italic' })).toHaveAttribute('aria-checked', 'false');
		});

		it('should run a command row and close the menu, in a menu that stays open on its choices', async () => {
			const user = userEvent.setup();
			const onAction = jest.fn();
			render(<WithSectionSelectionModes onAction={onAction} />);

			await openMenu(user);
			await user.click(screen.getByRole('menuitemcheckbox', { name: 'Mirror video' }));
			expect(screen.getByRole('menuitemcheckbox', { name: 'Mirror video' })).toHaveAttribute('aria-checked', 'true');

			await user.click(screen.getByRole('menuitem', { name: 'Settings' }));

			expect(onAction).toHaveBeenLastCalledWith('settings');
			await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
		});

		it('should run a command row and close the menu with Space', async () => {
			const user = userEvent.setup();
			const onAction = jest.fn();
			render(<WithSectionSelectionModes onAction={onAction} />);

			await openMenu(user);
			await user.keyboard('{End}');
			await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Settings' })).toHaveFocus());
			await user.keyboard(' ');

			expect(onAction).toHaveBeenCalledWith('settings');
			await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
		});

		it('should pick one row of a single section and close the menu, keeping the pick in the section', async () => {
			const user = userEvent.setup();
			render(<WithSectionSelectionModes />);

			await openMenu(user);
			await user.click(screen.getByRole('menuitemradio', { name: 'Back camera' }));
			await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

			await openMenu(user);
			expect(screen.getByRole('menuitemradio', { name: 'Back camera' })).toHaveAttribute('aria-checked', 'true');
			expect(screen.getByRole('menuitemradio', { name: 'Front camera' })).toHaveAttribute('aria-checked', 'false');
			expect(screen.getByRole('menuitemcheckbox', { name: 'Blur background' })).toHaveAttribute('aria-checked', 'true');
		});

		it('should move the focus across sections that hold their own selection with the arrow keys', async () => {
			const user = userEvent.setup();
			render(<WithSectionSelectionModes />);

			await user.tab();
			expect(screen.getByRole('button')).toHaveFocus();
			await user.keyboard('{Enter}');
			await waitFor(() => expect(screen.getByRole('menuitemradio', { name: 'Front camera' })).toHaveFocus());

			const order = [
				screen.getByRole('menuitemradio', { name: 'Back camera' }),
				screen.getByRole('menuitemcheckbox', { name: 'Blur background' }),
				screen.getByRole('menuitemcheckbox', { name: 'Mirror video' }),
				screen.getByRole('menuitem', { name: 'Settings' }),
			];
			for await (const row of order) {
				await user.keyboard('{ArrowDown}');
				await waitFor(() => expect(row).toHaveFocus());
			}

			await user.keyboard('{ArrowUp}');
			await waitFor(() => expect(screen.getByRole('menuitemcheckbox', { name: 'Mirror video' })).toHaveFocus());
		});

		it('should move the arrow keys on from the row the pointer last rested on in a section with its own selection', async () => {
			const user = userEvent.setup();
			render(<WithSectionSelectionModes />);

			await openMenu(user);
			const blur = screen.getByRole('menuitemcheckbox', { name: 'Blur background' });
			await user.hover(blur);
			await waitFor(() => expect(blur).toHaveClass('rcx-item--focused'));

			await user.keyboard('{ArrowDown}');

			await waitFor(() => expect(screen.getByRole('menuitemcheckbox', { name: 'Mirror video' })).toHaveFocus());
			expect(blur).not.toHaveClass('rcx-item--focused');
		});

		it('should keep the rows the menu disables disabled in a section with its own selection', async () => {
			const user = userEvent.setup();
			const onAction = jest.fn();
			const onSelectionChange = jest.fn();
			render(
				<Menu title='Camera' disabledKeys={['back']} onAction={onAction}>
					<MenuSection title='Camera' selectionMode='single' defaultSelectedKeys={['front']} onSelectionChange={onSelectionChange}>
						<MenuItem key='front'>Front camera</MenuItem>
						<MenuItem key='back'>Back camera</MenuItem>
					</MenuSection>
				</Menu>,
			);

			await openMenu(user);
			const back = screen.getByRole('menuitemradio', { name: 'Back camera' });
			expect(back).toHaveAttribute('aria-disabled', 'true');

			await user.click(back);

			expect(onAction).not.toHaveBeenCalled();
			expect(onSelectionChange).not.toHaveBeenCalled();
			expect(back).toHaveAttribute('aria-checked', 'false');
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
