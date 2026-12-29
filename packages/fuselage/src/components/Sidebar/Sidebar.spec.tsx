import { composeStories } from '@storybook/react';
import { act, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { useState } from 'react';
import { createPortal } from 'react-dom';

import { render } from '../../testing.js';
import * as stories from './Sidebar.stories.js';
import { SidebarCollapseGroup } from './SidebarCollapseGroup.js';
import { SidebarCollapseGroupMenu } from './SidebarCollapseGroupMenu.js';
import { SidebarDivider } from './SidebarDivider.js';
import { SidebarItem } from './SidebarItem/index.js';
import SidebarLink from './SidebarLink.js';

const { Default } = composeStories(stories);

describe('[Sidebar Default story]', () => {
	it('renders without crashing', () => {
		render(<Default />);

		expect(screen.getByText('You’ve reached the limit active contacts this month')).toBeInTheDocument();
	});
	it('should have no a11y violations', async () => {
		const { container } = render(<Default />);

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});
});

describe('[SidebarCollapseGroup]', () => {
	it('should render an `ItemGroupHeader` whose toggle collapses a list named by the title', async () => {
		const { container } = render(
			<SidebarCollapseGroup
				title='Favorites'
				defaultExpanded
				menu={
					<SidebarCollapseGroupMenu data-testid='menu'>
						<button type='button'>Options</button>
					</SidebarCollapseGroupMenu>
				}
			>
				<div role='listitem'>general</div>
			</SidebarCollapseGroup>,
		);

		const toggle = screen.getByRole('button', { name: 'Favorites' });
		const list = screen.getByRole('list', { name: 'Favorites' });

		expect(toggle).toHaveClass('rcx-item-group-title', 'rcx-sidebar-collapse-group__bar-button');
		// oxlint-disable-next-line testing-library/no-node-access -- the `ItemGroupHeader` has no role, label or text of its own
		expect(toggle.closest('.rcx-item-group-header')).toHaveClass('rcx-item-group-header', 'rcx-sidebar-collapse-group__bar');
		expect(list).toHaveClass('rcx-item-group', 'rcx-sidebar-collapse-group__panel--expanded');
		expect(toggle).toHaveAttribute('aria-controls', list.id);
		expect(toggle).not.toContainElement(screen.getByRole('button', { name: 'Options' }));
		expect(screen.getByTestId('menu')).toHaveClass('rcx-item__actions', 'rcx-item__actions--reveal-hover');

		await userEvent.click(toggle);

		expect(toggle).toHaveAttribute('aria-expanded', 'false');
		expect(list).not.toHaveClass('rcx-sidebar-collapse-group__panel--expanded');

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});

	it('should report the next state and follow the `expanded` prop when controlled', async () => {
		const onToggle = jest.fn();
		const { rerender } = render(
			<SidebarCollapseGroup title='Favorites' expanded onToggle={onToggle}>
				<div role='listitem'>general</div>
			</SidebarCollapseGroup>,
		);

		const toggle = screen.getByRole('button', { name: 'Favorites' });

		await userEvent.click(toggle);

		expect(onToggle).toHaveBeenCalledTimes(1);
		expect(onToggle).toHaveBeenLastCalledWith(false);
		expect(toggle).toHaveAttribute('aria-expanded', 'true');

		rerender(
			<SidebarCollapseGroup title='Favorites' expanded={false} onToggle={onToggle}>
				<div role='listitem'>general</div>
			</SidebarCollapseGroup>,
		);

		expect(toggle).toHaveAttribute('aria-expanded', 'false');
	});

	it('should report once per Enter press and ignore repeats', async () => {
		const onToggle = jest.fn();
		render(
			<SidebarCollapseGroup title='Favorites' expanded onToggle={onToggle}>
				<div role='listitem'>general</div>
			</SidebarCollapseGroup>,
		);

		screen.getByRole('button', { name: 'Favorites' }).focus();
		await userEvent.keyboard('{Enter>2}');

		expect(onToggle).toHaveBeenCalledTimes(1);
		expect(onToggle).toHaveBeenLastCalledWith(false);
	});

	it('should toggle itself and report the next state when uncontrolled', async () => {
		const onToggle = jest.fn();
		render(
			<SidebarCollapseGroup title='Favorites' defaultExpanded onToggle={onToggle}>
				<div role='listitem'>general</div>
			</SidebarCollapseGroup>,
		);

		const toggle = screen.getByRole('button', { name: 'Favorites' });

		await userEvent.click(toggle);

		expect(onToggle).toHaveBeenLastCalledWith(false);
		expect(toggle).toHaveAttribute('aria-expanded', 'false');
	});
});

describe('[SidebarCollapseGroup actions]', () => {
	it('renders the actions after the title, outside the toggle and before the menu', async () => {
		const { container } = render(
			<SidebarCollapseGroup
				title='Channels'
				defaultExpanded
				actions={<button type='button'>Filter</button>}
				menu={
					<SidebarCollapseGroupMenu>
						<button type='button'>Options</button>
					</SidebarCollapseGroupMenu>
				}
			>
				<div role='listitem'>general</div>
			</SidebarCollapseGroup>,
		);

		const toggle = screen.getByRole('button', { name: 'Channels' });
		const filter = screen.getByRole('button', { name: 'Filter' });
		const options = screen.getByRole('button', { name: 'Options' });

		expect(toggle).not.toContainElement(filter);
		expect(toggle.compareDocumentPosition(filter) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(filter.compareDocumentPosition(options) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});

	it('moves focus to the title when the focused action disappears', () => {
		const { rerender } = render(
			<SidebarCollapseGroup title='Channels' defaultExpanded actions={<button type='button'>Filter</button>}>
				<div role='listitem'>general</div>
			</SidebarCollapseGroup>,
		);

		screen.getByRole('button', { name: 'Filter' }).focus();
		rerender(
			<SidebarCollapseGroup title='Channels' defaultExpanded>
				<div role='listitem'>general</div>
			</SidebarCollapseGroup>,
		);

		expect(screen.getByRole('button', { name: 'Channels' })).toHaveFocus();
	});

	it('keeps focus on the title while the actions come and go', () => {
		const group = (expanded: boolean) => (
			<SidebarCollapseGroup title='Channels' expanded={expanded} actions={expanded && <button type='button'>Filter</button>}>
				<div role='listitem'>general</div>
			</SidebarCollapseGroup>
		);
		const { rerender } = render(group(true));
		screen.getByRole('button', { name: 'Channels' }).focus();

		rerender(group(false));
		expect(screen.getByRole('button', { name: 'Channels' })).toHaveFocus();

		rerender(group(true));
		expect(screen.getByRole('button', { name: 'Channels' })).toHaveFocus();
	});

	it('leaves focus where the user put it when an action disappears unfocused', async () => {
		const { rerender } = render(
			<SidebarCollapseGroup
				title='Channels'
				defaultExpanded
				actions={<button type='button'>Filter</button>}
				menu={
					<SidebarCollapseGroupMenu>
						<button type='button'>Options</button>
					</SidebarCollapseGroupMenu>
				}
			>
				<div role='listitem'>general</div>
			</SidebarCollapseGroup>,
		);

		screen.getByRole('button', { name: 'Filter' }).focus();
		await userEvent.tab();
		expect(screen.getByRole('button', { name: 'Options' })).toHaveFocus();

		rerender(
			<SidebarCollapseGroup
				title='Channels'
				defaultExpanded
				menu={
					<SidebarCollapseGroupMenu>
						<button type='button'>Options</button>
					</SidebarCollapseGroupMenu>
				}
			>
				<div role='listitem'>general</div>
			</SidebarCollapseGroup>,
		);

		expect(screen.getByRole('button', { name: 'Options' })).toHaveFocus();
	});

	it('keeps focus in a portaled menu of an action while the header re-renders', async () => {
		const PortalMenu = () => {
			const [open, setOpen] = useState(false);
			return (
				<>
					<button type='button' onClick={() => setOpen(true)}>
						Options
					</button>
					{open && createPortal(<button type='button'>Rename</button>, document.body)}
				</>
			);
		};
		const group = (badge: string) => (
			<SidebarCollapseGroup title='Channels' expanded badge={badge} actions={<PortalMenu />}>
				<div role='listitem'>general</div>
			</SidebarCollapseGroup>
		);
		const { rerender } = render(group('1'));

		await userEvent.click(screen.getByRole('button', { name: 'Options' }));
		screen.getByRole('button', { name: 'Rename' }).focus();
		rerender(group('2'));

		expect(screen.getByRole('button', { name: 'Rename' })).toHaveFocus();
	});

	it('does not pull focus back later when an action removed itself', () => {
		let hide: () => void = () => undefined;
		const Removable = () => {
			const [shown, setShown] = useState(true);
			hide = () => setShown(false);
			return shown ? <button type='button'>Filter</button> : null;
		};
		const group = (badge: string) => (
			<>
				<SidebarCollapseGroup title='Channels' expanded badge={badge} actions={<Removable />}>
					<div role='listitem'>general</div>
				</SidebarCollapseGroup>
				<input aria-label='Search' />
			</>
		);
		const { rerender } = render(group('1'));

		screen.getByRole('button', { name: 'Filter' }).focus();
		act(() => hide());
		screen.getByRole('textbox', { name: 'Search' }).focus();
		rerender(group('2'));

		expect(screen.getByRole('textbox', { name: 'Search' })).toHaveFocus();
	});
});

describe('[SidebarDivider]', () => {
	it('should render a separator as `ItemDivider`', () => {
		render(<SidebarDivider />);

		expect(screen.getByRole('separator')).toHaveClass('rcx-item-divider', 'rcx-sidebar--divider');
	});
});

describe('[Sidebar insets]', () => {
	it('should inset the collapse group header, rows and links by `md`', () => {
		render(
			<>
				<SidebarCollapseGroup title='Favorites' defaultExpanded>
					<div role='listitem'>general</div>
				</SidebarCollapseGroup>
				<SidebarItem href='#general'>general</SidebarItem>
				<SidebarLink href='#directory'>Directory</SidebarLink>
			</>,
		);

		// oxlint-disable-next-line testing-library/no-node-access -- the `ItemGroupHeader` has no role, label or text of its own
		expect(screen.getByRole('button', { name: 'Favorites' }).closest('.rcx-item-group-header')).toHaveClass(
			'rcx-item-group-header--inset-md',
		);
		expect(screen.getByRole('link', { name: 'general' })).toHaveClass('rcx-item--inset-md');
		expect(screen.getByRole('link', { name: 'Directory' })).toHaveClass('rcx-item--inset-md');
	});
});
