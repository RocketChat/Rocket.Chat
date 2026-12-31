import { composeStories } from '@storybook/react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { ReactNode } from 'react';
import { createRef, Profiler } from 'react';
import { renderToString } from 'react-dom/server';

import {
	Item,
	ItemActions,
	ItemContent,
	ItemDescription,
	ItemDisclosure,
	ItemDivider,
	ItemGroup,
	ItemGroupHeader,
	ItemGroupTitle,
	ItemIcon,
	ItemLink,
	ItemMedia,
	ItemMeta,
	ItemSkeleton,
	ItemTitle,
} from '.';
import { render } from '../../testing';
import * as stories from './Item.stories';

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

describe('[Item Rendering]', () => {
	test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
		const { container } = render(<Story />);

		const results = await axe(container);
		expect(results).toHaveNoViolations();
	});
});

describe('Item', () => {
	it('renders a div with no inset', () => {
		render(<Item data-testid='item' />);

		const item = screen.getByTestId('item');
		expect(item.tagName).toBe('DIV');
		expect(item).toHaveClass('rcx-item');
		expect(item.className).not.toMatch(/--inset-/);
	});

	it('renders the element passed to `is`', () => {
		render(
			<ul>
				<Item is='li' data-testid='item' />
			</ul>,
		);

		expect(screen.getByTestId('item').tagName).toBe('LI');
	});

	it.each([
		[{ inset: 'lg' as const }, 'rcx-item--inset-lg'],
		[{ selected: true }, 'rcx-item--selected'],
		[{ highlighted: true }, 'rcx-item--highlighted'],
		[{ focused: true }, 'rcx-item--focused'],
		[{ disabled: true }, 'rcx-item--disabled'],
		[{ variant: 'danger' as const }, 'rcx-item--danger'],
	])('maps %o to the %s modifier', (props, className) => {
		render(<Item {...props} data-testid='item' />);

		expect(screen.getByTestId('item')).toHaveClass(className);
	});

	it('keeps a custom className', () => {
		render(<Item className='custom' data-testid='item' />);

		expect(screen.getByTestId('item')).toHaveClass('rcx-item', 'custom');
	});

	it('forwards its ref', () => {
		const ref = createRef<HTMLElement>();
		render(<Item ref={ref} data-testid='item' />);

		expect(ref.current).toBe(screen.getByTestId('item'));
	});

	it('calls onClick and marks the row clickable', async () => {
		const onClick = jest.fn();
		render(
			<Item onClick={onClick} data-testid='item'>
				<ItemTitle>Row</ItemTitle>
			</Item>,
		);

		await userEvent.click(screen.getByText('Row'));

		expect(onClick).toHaveBeenCalledTimes(1);
		expect(screen.getByTestId('item')).toHaveClass('rcx-item--clickable');
	});

	it('aligns slots to the start and shows the hover surface on request', () => {
		render(<Item align='start' hoverable data-testid='item' />);

		expect(screen.getByTestId('item')).toHaveClass('rcx-item--align-start', 'rcx-item--hoverable');
	});

	it('ignores clicks while disabled', async () => {
		const onClick = jest.fn();
		render(
			<Item onClick={onClick} disabled>
				<ItemTitle>Row</ItemTitle>
			</Item>,
		);

		await userEvent.click(screen.getByText('Row'));

		expect(onClick).not.toHaveBeenCalled();
	});

	it('does not set a role or ARIA state on its own', () => {
		render(<Item selected disabled data-testid='item' />);

		const item = screen.getByTestId('item');
		expect(item).not.toHaveAttribute('role');
		expect(item).not.toHaveAttribute('aria-selected');
		expect(item).not.toHaveAttribute('aria-disabled');
	});

	it('is labelled by its titles as a menu item', () => {
		render(
			<Item role='menuitem' data-testid='item'>
				<ItemContent>
					<ItemTitle id='title'>Title</ItemTitle>
				</ItemContent>
			</Item>,
		);

		expect(screen.getByTestId('item')).toHaveAttribute('aria-labelledby', 'title');
	});

	it('renders once on mount when it is not a menu item', () => {
		const onRender = jest.fn();

		render(
			<Profiler id='item' onRender={onRender}>
				<Item>
					<ItemContent>
						<ItemTitle>Title</ItemTitle>
					</ItemContent>
				</Item>
			</Profiler>,
		);

		expect(onRender).toHaveBeenCalledTimes(1);
	});

	it('renders once on mount without a labelled icon', () => {
		const onRender = jest.fn();

		render(
			<Profiler id='item' onRender={onRender}>
				<Item>
					<ItemIcon />
					<ItemTitle>
						<ItemLink href='#kenji'>Kenji Takahashi</ItemLink>
					</ItemTitle>
				</Item>
			</Profiler>,
		);

		expect(onRender).toHaveBeenCalledTimes(1);
	});

	it('references only ids that exist, and keeps ids unique, with two labelled icons', () => {
		const { container } = render(
			<Item role='menuitem'>
				<ItemIcon label='Away' />
				<ItemIcon label='Raised hand' />
				<ItemContent>
					<ItemTitle>Title</ItemTitle>
					<ItemTitle>
						<ItemLink href='#kenji'>Kenji</ItemLink>
					</ItemTitle>
				</ItemContent>
			</Item>,
		);

		// oxlint-disable-next-line testing-library/no-container, testing-library/no-node-access -- the invariant covers every id in the tree, which no query can enumerate
		const ids = Array.from(container.querySelectorAll('[id]')).map((element) => element.id);
		expect(new Set(ids).size).toBe(ids.length);

		// oxlint-disable-next-line testing-library/no-container, testing-library/no-node-access -- the invariant covers every id reference in the tree, which no query can enumerate
		container.querySelectorAll('[aria-describedby], [aria-labelledby]').forEach((element) => {
			const refs = `${element.getAttribute('aria-describedby') ?? ''} ${element.getAttribute('aria-labelledby') ?? ''}`
				.split(' ')
				.filter(Boolean);
			// oxlint-disable-next-line testing-library/no-container, testing-library/no-node-access -- resolves a raw id reference, which no query can look up
			refs.forEach((id) => expect(container.querySelector(`[id="${CSS.escape(id)}"]`)).not.toBeNull());
		});
	});

	it('describes a menu item by an icon that has its own id', () => {
		render(
			<Item role='menuitem' data-testid='item'>
				<ItemIcon id='own-icon' label='Selected' />
				<ItemTitle>Title</ItemTitle>
			</Item>,
		);

		expect(screen.getByTestId('item')).toHaveAttribute('aria-describedby', 'own-icon');
	});

	it.each([
		[{ multiline: true }, 'rcx-item--multiline'],
		[{ interactive: true }, 'rcx-item--interactive'],
	])('maps %o to the %s modifier', (props, className) => {
		render(<Item {...props} data-testid='item' />);

		expect(screen.getByTestId('item')).toHaveClass(className);
	});
});

describe('ItemLink', () => {
	it('renders an anchor by default', () => {
		render(
			<Item>
				<ItemLink href='#general'>general</ItemLink>
			</Item>,
		);

		expect(screen.getByRole('link', { name: 'general' })).toHaveAttribute('href', '#general');
	});

	it('renders a button of type button with `is="button"`', async () => {
		const onClick = jest.fn();
		render(
			<Item>
				<ItemLink is='button' onClick={onClick}>
					Kenji Takahashi
				</ItemLink>
			</Item>,
		);

		const button = screen.getByRole('button', { name: 'Kenji Takahashi' });
		expect(button).toHaveAttribute('type', 'button');

		await userEvent.click(button);
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it('is described by the labelled icons of its row', () => {
		render(
			<Item>
				<ItemIcon label='Away' />
				<ItemTitle>
					<ItemLink href='#kenji'>Kenji Takahashi</ItemLink>
				</ItemTitle>
			</Item>,
		);

		const icon = screen.getByRole('img', { name: 'Away' });
		expect(screen.getByRole('link', { name: 'Kenji Takahashi' })).toHaveAttribute('aria-describedby', icon.id);
	});

	it('keeps its own description alongside the icon label', () => {
		render(
			<Item>
				<ItemIcon label='Private channel' />
				<ItemTitle>
					<ItemLink href='#ops' aria-describedby='hint'>
						ops-oncall
					</ItemLink>
				</ItemTitle>
				<span id='hint'>3 unread messages</span>
			</Item>,
		);

		const icon = screen.getByRole('img', { name: 'Private channel' });
		expect(screen.getByRole('link', { name: 'ops-oncall' })).toHaveAttribute('aria-describedby', `hint ${icon.id}`);
	});

	it('is not described by a decorative icon', () => {
		render(
			<Item>
				<ItemIcon />
				<ItemTitle>
					<ItemLink href='#general'>general</ItemLink>
				</ItemTitle>
			</Item>,
		);

		expect(screen.getByRole('link', { name: 'general' })).not.toHaveAttribute('aria-describedby');
	});
});

describe('ItemIcon', () => {
	it('exposes its label as an image', () => {
		render(<ItemIcon label='Team' />);

		expect(screen.getByRole('img', { name: 'Team' })).toBeInTheDocument();
	});

	it('is hidden from assistive technology without a label', () => {
		render(<ItemIcon data-testid='icon' />);

		expect(screen.getByTestId('icon')).toHaveAttribute('aria-hidden', 'true');
	});
});

describe('ItemGroup', () => {
	it('is labelled by the title of its header', () => {
		render(
			<ItemGroup is='ul'>
				<ItemGroupHeader is='li' aria-hidden>
					<ItemGroupTitle>Moderators</ItemGroupTitle>
				</ItemGroupHeader>
				<Item is='li'>Gabriel</Item>
			</ItemGroup>,
		);

		expect(screen.getByRole('list', { name: 'Moderators' })).toBeInTheDocument();
	});

	it('keeps a label passed by the consumer', () => {
		render(
			<ItemGroup is='ul' aria-label='All members'>
				<ItemGroupHeader is='li' aria-hidden>
					<ItemGroupTitle>Moderators</ItemGroupTitle>
				</ItemGroupHeader>
			</ItemGroup>,
		);

		expect(screen.getByRole('list', { name: 'All members' })).toBeInTheDocument();
	});

	it('has no label without a title', () => {
		render(<ItemGroup is='ul' data-testid='group' />);

		expect(screen.getByTestId('group')).not.toHaveAttribute('aria-labelledby');
	});

	describe('in server-rendered markup', () => {
		const Collapsed = (_props: { children: ReactNode }) => null;

		afterEach(() => {
			document.body.innerHTML = '';
		});

		it('is labelled by its title', () => {
			document.body.innerHTML = renderToString(
				<ItemGroup is='ul'>
					<ItemGroupHeader is='li' aria-hidden>
						<ItemGroupTitle>Moderators</ItemGroupTitle>
					</ItemGroupHeader>
					<Item is='li'>Gabriel</Item>
				</ItemGroup>,
			);

			expect(screen.getByRole('list', { name: 'Moderators' })).toBeInTheDocument();
		});

		it('is labelled by a title with its own id', () => {
			document.body.innerHTML = renderToString(
				<ItemGroup is='ul'>
					<ItemGroupHeader is='li'>
						<ItemGroupTitle id='custom-id'>Moderators</ItemGroupTitle>
					</ItemGroupHeader>
				</ItemGroup>,
			);

			expect(screen.getByRole('list', { name: 'Moderators' })).toHaveAttribute('aria-labelledby', 'custom-id');
		});

		it('is not labelled by a title that its parent does not render', () => {
			document.body.innerHTML = renderToString(
				<ItemGroup data-testid='group'>
					<Collapsed>
						<ItemGroupTitle>Hidden</ItemGroupTitle>
					</Collapsed>
				</ItemGroup>,
			);

			expect(screen.getByTestId('group')).not.toHaveAttribute('aria-labelledby');
		});

		it('is labelled by the rendered title when another one is not rendered', () => {
			document.body.innerHTML = renderToString(
				<ItemGroup data-testid='group'>
					<Collapsed>
						<ItemGroupTitle id='hidden-id'>Hidden</ItemGroupTitle>
					</Collapsed>
					<ItemGroupTitle>Moderators</ItemGroupTitle>
				</ItemGroup>,
			);

			expect(screen.getByTestId('group')).toHaveAccessibleName('Moderators');
		});

		it('is not labelled by the title of a nested group', () => {
			document.body.innerHTML = renderToString(
				<ItemGroup data-testid='outer'>
					<ItemGroup data-testid='inner'>
						<ItemGroupTitle>Moderators</ItemGroupTitle>
					</ItemGroup>
				</ItemGroup>,
			);

			expect(screen.getByTestId('outer')).not.toHaveAttribute('aria-labelledby');
			expect(screen.getByTestId('inner')).toHaveAccessibleName('Moderators');
		});
	});

	it('gives each of its titles a different id', () => {
		render(
			<ItemGroup data-testid='group'>
				<ItemGroupTitle data-testid='first'>First</ItemGroupTitle>
				<ItemGroupTitle data-testid='second'>Second</ItemGroupTitle>
			</ItemGroup>,
		);

		const first = screen.getByTestId('first').id;
		const second = screen.getByTestId('second').id;
		expect(first).not.toBe(second);
		expect(screen.getByTestId('group')).toHaveAttribute('aria-labelledby', `${first} ${second}`);
	});

	it('is labelled by a title that another component renders', () => {
		const Header = () => <ItemGroupTitle>Moderators</ItemGroupTitle>;

		render(
			<ItemGroup is='ul'>
				<li>
					<Header />
				</li>
			</ItemGroup>,
		);

		expect(screen.getByRole('list', { name: 'Moderators' })).toBeInTheDocument();
	});

	it('marks nested groups with their depth, capped at 4, and inherits the density unless it sets its own', () => {
		render(
			<ItemGroup data-testid='depth-0' density='extended' guide>
				<ItemGroup data-testid='depth-1' guide>
					<ItemGroup>
						<ItemGroup>
							<ItemGroup data-testid='depth-4'>
								<ItemGroup data-testid='depth-5' density='compact' />
							</ItemGroup>
						</ItemGroup>
					</ItemGroup>
				</ItemGroup>
			</ItemGroup>,
		);

		const root = screen.getByTestId('depth-0');
		expect(root.className).not.toMatch(/--depth-/);
		expect(root).not.toHaveClass('rcx-item-group--guide');
		expect(screen.getByTestId('depth-1')).toHaveClass('rcx-item-group--depth-1', 'rcx-item-group--extended', 'rcx-item-group--guide');
		expect(screen.getByTestId('depth-4')).toHaveClass('rcx-item-group--depth-4');
		expect(screen.getByTestId('depth-5')).toHaveClass('rcx-item-group--depth-4');
		expect(screen.getByTestId('depth-5')).not.toHaveClass('rcx-item-group--extended');
	});
});

describe('ItemDisclosure', () => {
	it('toggles without pressing the row it leads', async () => {
		const onRowPress = jest.fn();
		const onToggle = jest.fn();
		render(
			<Item onPress={onRowPress}>
				<ItemDisclosure expanded={false} label='Engineering rooms' onPress={onToggle} />
			</Item>,
		);

		await userEvent.click(screen.getByRole('button', { name: 'Engineering rooms' }));

		expect(onToggle).toHaveBeenCalledTimes(1);
		expect(onRowPress).not.toHaveBeenCalled();
	});

	it('keeps its column on the rows of the group that have none', () => {
		render(
			<ItemGroup>
				<Item data-testid='parent'>
					<ItemDisclosure expanded label='Engineering rooms' />
				</Item>
				<Item data-testid='leaf' />
			</ItemGroup>,
		);

		// oxlint-disable-next-line testing-library/no-node-access -- the column is an aria-hidden slot with no accessible query
		expect(screen.getByTestId('parent').firstElementChild).toBe(screen.getByRole('button', { name: 'Engineering rooms' }));
		// oxlint-disable-next-line testing-library/no-node-access -- the column is an aria-hidden slot with no accessible query
		expect(screen.getByTestId('leaf').firstElementChild).toHaveClass('rcx-item__disclosure-spacer');
	});
});

describe('ItemGroupHeader', () => {
	it('maps inset and sticky to modifiers', () => {
		render(<ItemGroupHeader inset='lg' sticky data-testid='header' />);

		expect(screen.getByTestId('header')).toHaveClass('rcx-item-group-header--inset-lg', 'rcx-item-group-header--sticky');
	});
});

describe('ItemGroupTitle', () => {
	it('renders a button of type button when collapsible', () => {
		render(
			<ItemGroupTitle is='button' aria-expanded>
				Favorites
			</ItemGroupTitle>,
		);

		expect(screen.getByRole('button', { name: 'Favorites' })).toHaveAttribute('type', 'button');
	});

	it('does not set a type on other elements', () => {
		render(<ItemGroupTitle is='h3'>Favorites</ItemGroupTitle>);

		expect(screen.getByRole('heading', { name: 'Favorites' })).not.toHaveAttribute('type');
	});
});

describe('ItemActions', () => {
	it('wraps its children for the hover reveal', () => {
		render(
			<ItemActions reveal='hover' data-testid='actions'>
				<button type='button'>Options</button>
			</ItemActions>,
		);

		const actions = screen.getByTestId('actions');
		expect(actions).toHaveClass('rcx-item__actions--reveal-hover');
		// oxlint-disable-next-line testing-library/no-node-access -- the inner wrapper has no role, label or text of its own
		expect(actions.firstElementChild).toHaveClass('rcx-item__actions-inner');
	});

	it('keeps hidden actions reachable with the keyboard', async () => {
		render(
			<Item>
				<ItemTitle>
					<ItemLink href='#general'>general</ItemLink>
				</ItemTitle>
				<ItemActions reveal='hover'>
					<button type='button'>Options</button>
				</ItemActions>
			</Item>,
		);

		await userEvent.tab();
		expect(screen.getByRole('link', { name: 'general' })).toHaveFocus();

		await userEvent.tab();
		expect(screen.getByRole('button', { name: 'Options' })).toHaveFocus();
	});
});

describe('ItemDescription', () => {
	it('renders a span when inline, so it can sit inside a button', () => {
		render(<ItemDescription inline>@kenji</ItemDescription>);

		expect(screen.getByText('@kenji').tagName).toBe('SPAN');
		expect(screen.getByText('@kenji')).toHaveClass('rcx-item__description--inline');
	});
});

describe('ItemTitle and ItemDescription text', () => {
	it('truncate by default and wrap when `truncate` is false', () => {
		render(
			<Item>
				<ItemContent>
					<ItemTitle>Name</ItemTitle>
					<ItemDescription>Status</ItemDescription>
					<ItemTitle truncate={false}>Long name</ItemTitle>
					<ItemDescription truncate={false}>Long status</ItemDescription>
				</ItemContent>
			</Item>,
		);

		expect(screen.getByText('Name')).not.toHaveClass('rcx-item__title--wrap');
		expect(screen.getByText('Status')).not.toHaveClass('rcx-item__description--wrap');
		expect(screen.getByText('Long name')).toHaveClass('rcx-item__title--wrap');
		expect(screen.getByText('Long status')).toHaveClass('rcx-item__description--wrap');
	});

	it('uses the title text size for a `large` description', () => {
		render(
			<>
				<ItemDescription>Away</ItemDescription>
				<ItemDescription size='large'>Busy</ItemDescription>
			</>,
		);

		expect(screen.getByText('Away')).not.toHaveClass('rcx-item__description--large');
		expect(screen.getByText('Busy')).toHaveClass('rcx-item__description--large');
	});
});

describe('ItemMeta', () => {
	it('does not truncate by default', () => {
		render(<ItemMeta>10:42</ItemMeta>);

		expect(screen.getByText('10:42')).toHaveClass('rcx-item__meta');
		expect(screen.getByText('10:42')).not.toHaveClass('rcx-item__meta--truncate');
	});

	it('truncates when `truncate` is set', () => {
		render(<ItemMeta truncate>Invite one user to join this channel</ItemMeta>);

		expect(screen.getByText('Invite one user to join this channel')).toHaveClass('rcx-item__meta--truncate');
	});
});

describe('ItemMedia', () => {
	it('keeps the icon box with `variant="icon"`', () => {
		render(<ItemMedia variant='icon' data-testid='media' />);

		expect(screen.getByTestId('media')).toHaveClass('rcx-item__media--icon');
	});
});

describe('ItemDivider', () => {
	it('renders without a role unless one is passed', () => {
		render(
			<>
				<ItemDivider data-testid='plain' />
				<ItemDivider role='separator' inset='md' />
			</>,
		);

		expect(screen.getByTestId('plain')).not.toHaveAttribute('role');
		expect(screen.getByRole('separator')).toHaveClass('rcx-item-divider--inset-md');
	});
});

describe('ItemSkeleton', () => {
	it('adds a description line and stays hidden from assistive technology', () => {
		const { container } = render(<ItemSkeleton mediaSize='x36' description />);

		// oxlint-disable-next-line testing-library/no-node-access -- the skeleton root is a plain div with no role, label or text
		const item = container.firstElementChild;
		expect(item).toHaveClass('rcx-item');
		expect(item).toHaveAttribute('aria-hidden', 'true');
		// oxlint-disable-next-line testing-library/no-container, testing-library/no-node-access -- the skeleton bars have no role, label or text
		expect(container.querySelectorAll('.rcx-skeleton')).toHaveLength(3);
	});

	it('shows one text line by default', () => {
		const { container } = render(<ItemSkeleton />);

		// oxlint-disable-next-line testing-library/no-container, testing-library/no-node-access -- the skeleton bars have no role, label or text
		expect(container.querySelectorAll('.rcx-skeleton')).toHaveLength(2);
	});
});

describe('ItemContent', () => {
	it('renders the content slot', () => {
		render(<ItemContent data-testid='content' />);

		expect(screen.getByTestId('content')).toHaveClass('rcx-item__content');
	});
});

describe('Sub-items stories', () => {
	const { SubItems } = composeStories(stories);

	it('hides a sub-list when its disclosure is toggled', async () => {
		render(<SubItems />);

		const toggle = screen.getByRole('button', { name: 'Engineering sub-items' });
		expect(screen.getByRole('list', { name: 'Engineering sub-items' })).toBeInTheDocument();

		await userEvent.click(toggle);

		expect(toggle).toHaveAttribute('aria-expanded', 'false');
		expect(screen.queryByRole('list', { name: 'Engineering sub-items' })).not.toBeInTheDocument();
	});
});
