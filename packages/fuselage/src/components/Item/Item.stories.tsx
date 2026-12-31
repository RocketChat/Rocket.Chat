import type { Meta, StoryObj } from '@storybook/react';
import type { ReactNode } from 'react';
import { useId, useState } from 'react';

import { Avatar } from '../Avatar';
import { Badge } from '../Badge';
import { Box } from '../Box';
import { IconButton } from '../Button';
import { Chevron } from '../Chevron';
import { Icon, type IconProps } from '../Icon';
import { Menu, MenuItem } from '../Menu';
import { leterAvatarUrls } from '../Sidebar/helpers';
import { StatusBullet, type StatusBulletProps } from '../StatusBullet';
import Item from './Item';
import ItemActions from './ItemActions';
import ItemContent from './ItemContent';
import ItemDescription from './ItemDescription';
import ItemDisclosure from './ItemDisclosure';
import ItemDivider from './ItemDivider';
import ItemGroup from './ItemGroup';
import ItemGroupHeader from './ItemGroupHeader';
import ItemGroupTitle from './ItemGroupTitle';
import ItemIcon from './ItemIcon';
import ItemLink from './ItemLink';
import ItemMedia from './ItemMedia';
import ItemMeta from './ItemMeta';
import ItemRow from './ItemRow';
import ItemSkeleton from './ItemSkeleton';
import ItemTitle from './ItemTitle';
import type { ItemInset } from './types';

export default {
	title: 'Navigation/Item',
	component: Item,
	subcomponents: {
		ItemGroup,
		ItemGroupHeader,
		ItemGroupTitle,
		ItemMedia,
		ItemIcon,
		ItemContent,
		ItemRow,
		ItemTitle,
		ItemDescription,
		ItemMeta,
		ItemActions,
		ItemLink,
		ItemDisclosure,
		ItemDivider,
		ItemSkeleton,
	},
	parameters: {
		docs: {
			description: {
				component:
					'A composable list row for the sidebar, search results, contextual bar lists, menus and selects.\n\n' +
					'**Rules**\n' +
					'- Compose rows from slots. A slot that is absent takes no space.\n' +
					'- Parts render a `div` and set no role. Pass `is`, `role` and ARIA attributes to fit the list pattern: `ul`/`li` for lists, `listbox`/`option` for pickers.\n' +
					'- Use `ItemLink` for the primary target, so actions sit beside the link instead of inside it.\n' +
					'- The row height follows its content: the taller of the media and the text lines. Size the avatar to set it.\n' +
					'- Use `inset` to align rows with their container gutter.\n' +
					'- Collapsing a group belongs to the component that owns it. `ItemGroupHeader` only shows text.\n' +
					'- For sub-items, wrap the parent row and a nested `ItemGroup` in one `li`. The nested group indents one level, and `ItemDisclosure` leads the parent row to show and hide it.\n' +
					'- Use sub-items only for children that belong to their parent, such as the rooms of a team or the threads of a room. Group unrelated rows under an `ItemGroupTitle` instead.',
			},
		},
		layout: 'padded',
		controls: { hideNoControlsWarning: true },
	},
	argTypes: {
		inset: {
			control: 'inline-radio',
			options: ['none', 'sm', 'md', 'lg'],
			description: 'Adds space between the row edge and its first and last slots.',
			table: { category: 'Layout', defaultValue: { summary: 'none' } },
		},
		selected: {
			control: 'boolean',
			table: { category: 'State' },
		},
		highlighted: {
			control: 'boolean',
			description: 'Emphasizes the row, as for unread rooms.',
			table: { category: 'State' },
		},
		focused: {
			control: 'boolean',
			description: 'Shows the hover surface for a virtual cursor.',
			table: { category: 'State' },
		},
		disabled: {
			control: 'boolean',
			table: { category: 'State' },
		},
		variant: {
			control: 'inline-radio',
			options: [undefined, 'danger'],
			table: { category: 'Kind' },
		},
		is: { control: false },
		children: { control: false },
	},
} satisfies Meta<typeof Item>;

type Story = StoryObj<typeof Item>;

type RoomType = 'channel' | 'private' | 'team' | 'discussion';

const roomTypeIcons: Record<RoomType, IconProps['name']> = {
	channel: 'hashtag',
	private: 'hashtag-lock',
	team: 'team',
	discussion: 'discussion',
};

const roomTypeLabels: Record<RoomType, string> = {
	channel: 'Public channel',
	private: 'Private channel',
	team: 'Team',
	discussion: 'Discussion',
};

const statusLabels: Record<NonNullable<StatusBulletProps['status']>, string> = {
	online: 'Online',
	away: 'Away',
	busy: 'Busy',
	offline: 'Offline',
	disabled: 'Disabled',
	loading: 'Loading',
};

type Room = {
	id: string;
	name: string;
	avatar: number;
	type?: RoomType;
	status?: StatusBulletProps['status'];
	time: string;
	preview: string;
	unread?: number;
	mention?: boolean;
};

const rooms: Room[] = [
	{
		id: 'general',
		name: 'general',
		avatar: 1,
		type: 'channel',
		time: '09:15',
		preview: 'Rafael: release notes for 8.2 are up',
		unread: 12,
	},
	{
		id: 'design-system',
		name: 'design-system',
		avatar: 2,
		type: 'team',
		time: '10:42',
		preview: 'Júlia: pushed the new Item stories to review',
		unread: 3,
	},
	{
		id: 'ops-oncall',
		name: 'ops-oncall',
		avatar: 3,
		type: 'private',
		time: 'Mon',
		preview: 'Incident #4812 resolved',
		unread: 1,
		mention: true,
	},
	{
		id: 'qa-release',
		name: 'qa-release',
		avatar: 0,
		type: 'channel',
		time: 'Sep 20',
		preview: 'Sam: regression run for 8.2.0-rc.3 passed',
	},
	{
		id: 'kenji',
		name: 'Kenji Takahashi',
		avatar: 0,
		status: 'away',
		time: 'Yesterday',
		preview: 'You: sounds good, merging after CI',
	},
	{
		id: 'mariana',
		name: 'Mariana Kovač',
		avatar: 1,
		status: 'online',
		time: '11:08',
		preview: 'Can you check the spacing in the Figma file?',
		unread: 1,
	},
	{
		id: 'priya',
		name: 'Priya Nair',
		avatar: 2,
		status: 'offline',
		time: 'Sep 18',
		preview: 'Priya: see you at the offsite',
	},
	{
		id: 'item-api',
		name: 'Item API review',
		avatar: 3,
		type: 'discussion',
		time: 'Sep 26',
		preview: 'Kenji: do we still need ItemRow?',
		unread: 4,
	},
];

const RoomIcon = ({ room }: { room: Room }) =>
	room.status ? (
		<ItemIcon label={statusLabels[room.status]}>
			<StatusBullet status={room.status} />
		</ItemIcon>
	) : (
		<ItemIcon label={roomTypeLabels[room.type ?? 'channel']}>
			<Icon name={roomTypeIcons[room.type ?? 'channel']} size='x16' />
		</ItemIcon>
	);

const RoomBadge = ({ room }: { room: Room }) =>
	room.unread ? (
		<Badge variant={room.mention ? 'danger' : 'primary'} title={`${room.unread} unread messages`}>
			{room.unread}
		</Badge>
	) : null;

const RoomMenu = ({ room }: { room: Room }) => (
	<Menu size='mini' aria-label={`Options for ${room.name}`} title='Options'>
		<MenuItem key='hide'>Hide</MenuItem>
		<MenuItem key='read'>Mark as read</MenuItem>
		<MenuItem key='favorite'>Favorite</MenuItem>
	</Menu>
);

type ViewMode = 'condensed' | 'medium' | 'extended';

const viewModeAvatarSize = {
	condensed: 'x20',
	medium: 'x28',
	extended: 'x36',
} as const;

type RoomRowProps = {
	room: Room;
	viewMode?: ViewMode;
	inset?: ItemInset;
	selected?: boolean;
};

const RoomRow = ({ room, viewMode = 'condensed', inset, selected }: RoomRowProps) => {
	const extended = viewMode === 'extended';

	return (
		<Item interactive is='li' inset={inset} selected={selected} highlighted={!!room.unread}>
			<ItemMedia>
				<Avatar size={viewModeAvatarSize[viewMode]} url={leterAvatarUrls[room.avatar]} alt='' />
			</ItemMedia>
			<ItemContent>
				<ItemRow>
					<RoomIcon room={room} />
					<ItemTitle>
						<ItemLink href={`#${room.id}`} aria-current={selected ? 'page' : undefined}>
							{room.name}
						</ItemLink>
					</ItemTitle>
					{extended && <ItemMeta>{room.time}</ItemMeta>}
				</ItemRow>
				{extended && (
					<ItemRow>
						<ItemDescription>{room.preview}</ItemDescription>
						<RoomBadge room={room} />
						<ItemActions reveal='hover'>
							<RoomMenu room={room} />
						</ItemActions>
					</ItemRow>
				)}
			</ItemContent>
			{!extended && <RoomBadge room={room} />}
			{!extended && (
				<ItemActions reveal='hover'>
					<RoomMenu room={room} />
				</ItemActions>
			)}
		</Item>
	);
};

const SidebarSurface = ({ children }: { children: ReactNode }) => (
	<Box backgroundColor='sidebar' width='x280' paddingBlock={8} paddingInline={4} borderRadius='medium'>
		{children}
	</Box>
);

const Caption = ({ children }: { children: ReactNode }) => (
	<Box fontScale='c2' color='hint' marginBlock={8}>
		{children}
	</Box>
);

export const Default: Story = {
	args: {
		inset: 'none',
		highlighted: true,
	},
	render: (args) => (
		<SidebarSurface>
			<ItemGroup is='ul' aria-label='Rooms'>
				<Item interactive is='li' {...args}>
					<ItemMedia>
						<Avatar size='x36' url={leterAvatarUrls[2]} alt='' />
					</ItemMedia>
					<ItemContent>
						<ItemRow>
							<ItemIcon label='Team'>
								<Icon name='team' size='x16' />
							</ItemIcon>
							<ItemTitle>
								<ItemLink href='#design-system'>design-system</ItemLink>
							</ItemTitle>
							<ItemMeta>10:42</ItemMeta>
						</ItemRow>
						<ItemRow>
							<ItemDescription>Júlia: pushed the new Item stories to review</ItemDescription>
							<Badge variant='primary' title='3 unread messages'>
								3
							</Badge>
							<ItemActions reveal='hover'>
								<IconButton size='mini' icon='kebab' aria-label='Options' />
							</ItemActions>
						</ItemRow>
					</ItemContent>
				</Item>
			</ItemGroup>
		</SidebarSurface>
	),
};

export const Heights: Story = {
	render: () => (
		<Box display='flex' flexDirection='column'>
			{(['condensed', 'medium', 'extended'] as const).map((viewMode) => (
				<div key={viewMode}>
					<Caption>{viewMode}</Caption>
					<SidebarSurface>
						<ItemGroup is='ul' aria-label={`${viewMode} rooms`}>
							<RoomRow room={rooms[0]} viewMode={viewMode} />
							<RoomRow room={rooms[4]} viewMode={viewMode} />
						</ItemGroup>
					</SidebarSurface>
				</div>
			))}
		</Box>
	),
};

export const DescriptionSizes: Story = {
	render: () => (
		<Box display='flex' flexDirection='column'>
			{(['default', 'large'] as const).map((size) => (
				<div key={size}>
					<Caption>{size}</Caption>
					<ItemGroup is='ul' aria-label={`${size} description`}>
						<Item is='li'>
							<ItemMedia>
								<Avatar size='x36' url={leterAvatarUrls[1]} alt='' />
							</ItemMedia>
							<ItemContent>
								<ItemTitle>Michael</ItemTitle>
								<ItemDescription size={size}>Away</ItemDescription>
							</ItemContent>
						</Item>
					</ItemGroup>
				</div>
			))}
		</Box>
	),
};

export const Insets: Story = {
	render: () => (
		<Box display='flex' flexDirection='column' width='x400'>
			{(['none', 'sm', 'md', 'lg'] as const).map((inset) => (
				<div key={inset}>
					<Caption>inset {inset}</Caption>
					<Box borderWidth='default' borderColor='extra-light'>
						<ItemGroup is='ul' aria-label={`Inset ${inset}`}>
							<Item interactive is='li' inset={inset}>
								<ItemMedia>
									<Avatar size='x28' url={leterAvatarUrls[1]} alt='' />
								</ItemMedia>
								<ItemContent>
									<ItemTitle>
										<ItemLink is='button'>Mariana Kovač</ItemLink>
									</ItemTitle>
								</ItemContent>
								<ItemActions>
									<IconButton size='small' icon='kebab' aria-label='Actions for Mariana Kovač' />
								</ItemActions>
							</Item>
						</ItemGroup>
					</Box>
				</div>
			))}
		</Box>
	),
};

export const States: Story = {
	render: () => (
		<Box display='flex' flexDirection='column' width='x280'>
			<Caption>Rows</Caption>
			<SidebarSurface>
				<ItemGroup is='ul' aria-label='Row states'>
					<RoomRow room={rooms[3]} />
					<RoomRow room={rooms[3]} selected />
					<RoomRow room={rooms[1]} />
				</ItemGroup>
			</SidebarSurface>
			<Caption>Options and menu items</Caption>
			<ItemGroup role='menu' aria-label='Option states'>
				<Item role='menuitem' tabIndex={-1} inset='md' focused>
					<ItemMedia variant='icon'>
						<Icon name='star' size='x20' />
					</ItemMedia>
					<ItemContent>
						<ItemTitle>Favorite (focused)</ItemTitle>
					</ItemContent>
				</Item>
				<Item role='menuitem' tabIndex={-1} inset='md' disabled aria-disabled='true'>
					<ItemMedia variant='icon'>
						<Icon name='bell-off' size='x20' />
					</ItemMedia>
					<ItemContent>
						<ItemTitle>Mute notifications (disabled)</ItemTitle>
					</ItemContent>
				</Item>
				<Item role='menuitem' tabIndex={-1} inset='md' variant='danger'>
					<ItemMedia variant='icon'>
						<Icon name='trash' size='x20' />
					</ItemMedia>
					<ItemContent>
						<ItemTitle>Leave room (danger)</ItemTitle>
					</ItemContent>
				</Item>
			</ItemGroup>
		</Box>
	),
};

export const Actions: Story = {
	render: () => (
		<Box display='flex' flexDirection='column' width='x280'>
			<Caption>reveal=&quot;always&quot;</Caption>
			<SidebarSurface>
				<ItemGroup is='ul' aria-label='Always visible actions'>
					<Item interactive is='li'>
						<ItemMedia>
							<Avatar size='x20' url={leterAvatarUrls[3]} alt='' />
						</ItemMedia>
						<ItemContent>
							<ItemTitle>
								<ItemLink href='#ops-oncall'>ops-oncall</ItemLink>
							</ItemTitle>
						</ItemContent>
						<ItemActions>
							<IconButton size='mini' icon='phone' aria-label='Join call in ops-oncall' />
							<IconButton size='mini' icon='kebab' aria-label='Options for ops-oncall' />
						</ItemActions>
					</Item>
				</ItemGroup>
			</SidebarSurface>
			<Caption>reveal=&quot;always&quot;, inside an ItemRow</Caption>
			<ItemGroup is='ul' aria-label='Always visible actions on the second line'>
				<Item interactive is='li' inset='md'>
					<ItemContent>
						<ItemRow>
							<Icon name='video' size='x16' />
							<ItemTitle>
								<ItemLink href='#ada-lovelace'>Ada Lovelace</ItemLink>
							</ItemTitle>
							<ItemMeta>Ringing…</ItemMeta>
						</ItemRow>
						<ItemRow>
							<ItemDescription>1 person joined</ItemDescription>
							<ItemActions>
								<IconButton size='mini' variant='secondary' icon='bell-off' aria-label='Silence call from Ada Lovelace' />
								<IconButton size='mini' variant='secondary' icon='cross' aria-label='Decline call from Ada Lovelace' />
							</ItemActions>
						</ItemRow>
					</ItemContent>
				</Item>
			</ItemGroup>
			<Caption>reveal=&quot;hover&quot;, shown on hover and focus</Caption>
			<SidebarSurface>
				<ItemGroup is='ul' aria-label='Actions revealed on hover'>
					<RoomRow room={rooms[0]} />
					<RoomRow room={rooms[2]} />
				</ItemGroup>
			</SidebarSurface>
		</Box>
	),
};

const HiddenActionsMenu = ({ label }: { label: string }) => (
	<ItemActions reveal='hover'>
		<IconButton size='mini' icon='kebab' aria-label={`Options for ${label}`} />
	</ItemActions>
);

export const HiddenActions: Story = {
	render: () => (
		<Box display='flex' flexDirection='column' width='x280'>
			<Caption>Rows: without actions, then with reveal=&quot;hover&quot; actions</Caption>
			<SidebarSurface>
				<ItemGroup is='ul' aria-label='Rows'>
					<Item is='li'>
						<ItemContent>
							<ItemTitle>design-team</ItemTitle>
						</ItemContent>
						<Badge variant='primary'>3</Badge>
					</Item>
					<Item is='li'>
						<ItemContent>
							<ItemTitle>design-team</ItemTitle>
						</ItemContent>
						<Badge variant='primary'>3</Badge>
						<HiddenActionsMenu label='design-team' />
					</Item>
				</ItemGroup>
			</SidebarSurface>
			<Caption>Extended rows: without actions, then with reveal=&quot;hover&quot; actions</Caption>
			<SidebarSurface>
				<ItemGroup is='ul' aria-label='Extended rows'>
					<Item is='li'>
						<ItemContent>
							<ItemRow>
								<ItemTitle>design-team</ItemTitle>
								<ItemMeta>12:45</ItemMeta>
							</ItemRow>
							<ItemRow>
								<ItemDescription>Mockups are ready</ItemDescription>
								<Badge variant='primary'>3</Badge>
							</ItemRow>
						</ItemContent>
					</Item>
					<Item is='li'>
						<ItemContent>
							<ItemRow>
								<ItemTitle>design-team</ItemTitle>
								<ItemMeta>12:45</ItemMeta>
							</ItemRow>
							<ItemRow>
								<ItemDescription>Mockups are ready</ItemDescription>
								<Badge variant='primary'>3</Badge>
								<HiddenActionsMenu label='design-team' />
							</ItemRow>
						</ItemContent>
					</Item>
				</ItemGroup>
			</SidebarSurface>
			<Caption>Group headers: without actions, then with reveal=&quot;hover&quot; actions</Caption>
			<SidebarSurface>
				<ItemGroupHeader>
					<ItemGroupTitle>Favorites</ItemGroupTitle>
					<Badge variant='primary'>3</Badge>
				</ItemGroupHeader>
				<ItemGroupHeader>
					<ItemGroupTitle>Favorites</ItemGroupTitle>
					<Badge variant='primary'>3</Badge>
					<HiddenActionsMenu label='Favorites' />
				</ItemGroupHeader>
			</SidebarSurface>
		</Box>
	),
};

export const Icons: Story = {
	render: () => (
		<SidebarSurface>
			<ItemGroup is='ul' aria-label='Rooms and direct messages'>
				{rooms.map((room) => (
					<RoomRow key={room.id} room={room} />
				))}
			</ItemGroup>
		</SidebarSurface>
	),
};

export const GroupHeaders: Story = {
	render: () => (
		<Box display='flex' flexDirection='column' width='x280'>
			<Caption>Plain</Caption>
			<ItemGroup is='ul'>
				<ItemGroupHeader is='li' aria-hidden>
					<ItemGroupTitle>Recent</ItemGroupTitle>
				</ItemGroupHeader>
				<RoomRow room={rooms[0]} />
			</ItemGroup>
			<Caption>With a count and an inset</Caption>
			<ItemGroup is='ul'>
				<ItemGroupHeader is='li' aria-hidden inset='lg'>
					<ItemGroupTitle>Moderators</ItemGroupTitle>
					<ItemMeta>2</ItemMeta>
				</ItemGroupHeader>
				<RoomRow room={rooms[5]} viewMode='medium' inset='lg' />
			</ItemGroup>
			<Caption>Tinted, at the top of a popup&apos;s list</Caption>
			<ItemGroup is='ul'>
				<ItemGroupHeader is='li' aria-hidden inset='md' tinted>
					<ItemGroupTitle>People</ItemGroupTitle>
				</ItemGroupHeader>
				<RoomRow room={rooms[0]} inset='md' />
			</ItemGroup>
			<Caption>As a heading, with actions</Caption>
			<section aria-labelledby='favorites-title'>
				<ItemGroupHeader>
					<ItemGroupTitle is='h3' id='favorites-title'>
						Favorites
					</ItemGroupTitle>
					<ItemActions reveal='hover'>
						<IconButton size='mini' icon='kebab' aria-label='Options for Favorites' />
					</ItemActions>
				</ItemGroupHeader>
				<ItemGroup is='ul' aria-labelledby='favorites-title'>
					<RoomRow room={rooms[1]} />
				</ItemGroup>
			</section>
		</Box>
	),
};

const CollapsibleGroup = ({
	title,
	defaultExpanded = true,
	children,
	unread,
}: {
	title: string;
	defaultExpanded?: boolean;
	children: ReactNode;
	unread?: number;
}) => {
	const [expanded, setExpanded] = useState(defaultExpanded);
	const id = title.toLowerCase().replace(/\s+/g, '-');

	return (
		<section aria-labelledby={`${id}-title`}>
			<ItemGroupHeader>
				<ItemGroupTitle
					is='button'
					id={`${id}-title`}
					aria-expanded={expanded}
					aria-controls={`${id}-list`}
					onClick={() => setExpanded((value) => !value)}
				>
					<Chevron size='x16' right={!expanded} />
					{title}
				</ItemGroupTitle>
				{!expanded && !!unread && (
					<Badge variant='primary' title={`${unread} unread messages`}>
						{unread}
					</Badge>
				)}
				<ItemActions reveal='hover'>
					<IconButton size='mini' icon='kebab' aria-label={`Options for ${title}`} />
				</ItemActions>
			</ItemGroupHeader>
			<ItemGroup is='ul' id={`${id}-list`} aria-labelledby={`${id}-title`} hidden={!expanded}>
				{children}
			</ItemGroup>
		</section>
	);
};

export const CollapsibleGroupHeaders: Story = {
	render: () => (
		<SidebarSurface>
			<CollapsibleGroup title='Favorites'>
				<RoomRow room={rooms[1]} />
				<RoomRow room={rooms[2]} />
			</CollapsibleGroup>
			<CollapsibleGroup title='Discussions' defaultExpanded={false} unread={4}>
				<RoomRow room={rooms[7]} />
			</CollapsibleGroup>
		</SidebarSurface>
	),
};

export const Dividers: Story = {
	render: () => (
		<Box display='flex' flexDirection='column' width='x280'>
			<Caption>Full width, under a header</Caption>
			<ItemGroup is='ul'>
				<ItemGroupHeader is='li' aria-hidden inset='lg'>
					<ItemGroupTitle>Owners</ItemGroupTitle>
				</ItemGroupHeader>
				<ItemDivider is='li' aria-hidden />
				<RoomRow room={rooms[4]} viewMode='medium' inset='lg' />
			</ItemGroup>
			<Caption>Inset to the rows</Caption>
			<ItemGroup is='ul' aria-label='Inset divider'>
				<RoomRow room={rooms[0]} inset='md' />
				<ItemDivider is='li' aria-hidden inset='md' />
				<RoomRow room={rooms[3]} inset='md' />
			</ItemGroup>
		</Box>
	),
};

export const Skeletons: Story = {
	render: () => (
		<Box display='flex' flexDirection='column' width='x280'>
			{(['condensed', 'medium', 'extended'] as const).map((viewMode) => (
				<div key={viewMode}>
					<Caption>{viewMode}</Caption>
					<SidebarSurface>
						<ItemGroup is='ul' aria-label={`Loading ${viewMode} rooms`} aria-busy>
							<ItemSkeleton is='li' mediaSize={viewModeAvatarSize[viewMode]} description={viewMode === 'extended'} />
							<ItemSkeleton is='li' mediaSize={viewModeAvatarSize[viewMode]} description={viewMode === 'extended'} />
						</ItemGroup>
					</SidebarSurface>
				</div>
			))}
		</Box>
	),
};

const members: {
	name: string;
	username: string;
	avatar: number;
	status: StatusBulletProps['status'];
}[] = [
	{ name: 'Kenji Takahashi', username: 'kenji', avatar: 0, status: 'away' },
	{
		name: 'Gabriel Henriques',
		username: 'gabriel.henriques',
		avatar: 1,
		status: 'offline',
	},
	{ name: 'Ana Ribeiro', username: 'ana.ribeiro', avatar: 2, status: 'online' },
	{ name: 'Sam Bello', username: 'sbello', avatar: 3, status: 'busy' },
];

const MemberRow = ({ member }: { member: (typeof members)[number] }) => (
	<Item interactive is='li' inset='lg'>
		<ItemMedia>
			<Avatar size='x28' url={leterAvatarUrls[member.avatar]} alt='' />
		</ItemMedia>
		<ItemIcon label={statusLabels[member.status ?? 'offline']}>
			<StatusBullet status={member.status} />
		</ItemIcon>
		<ItemContent>
			<ItemTitle>
				<ItemLink is='button'>
					{member.name} <ItemDescription inline>@{member.username}</ItemDescription>
				</ItemLink>
			</ItemTitle>
		</ItemContent>
		<ItemActions reveal='hover'>
			<IconButton size='small' icon='kebab' aria-label={`Actions for ${member.name}`} />
		</ItemActions>
	</Item>
);

const MembersGroup = ({ title, list }: { title: string; list: typeof members }) => (
	<ItemGroup is='ul'>
		<ItemGroupHeader is='li' aria-hidden inset='lg' sticky>
			<ItemGroupTitle>{title}</ItemGroupTitle>
			<ItemMeta>{list.length}</ItemMeta>
		</ItemGroupHeader>
		<ItemDivider is='li' aria-hidden />
		{list.map((member) => (
			<MemberRow key={member.username} member={member} />
		))}
	</ItemGroup>
);

export const NarrowList: Story = {
	render: () => (
		<Box width='x280' borderWidth='default' borderColor='extra-light'>
			<MembersGroup title='Members' list={members} />
		</Box>
	),
};

const SidebarRoomListDemo = ({ viewMode }: { viewMode: ViewMode }) => (
	<SidebarSurface>
		<CollapsibleGroup title='Favorites'>
			{rooms.slice(0, 3).map((room, index) => (
				<RoomRow key={room.id} room={room} viewMode={viewMode} selected={index === 1} />
			))}
		</CollapsibleGroup>
		<CollapsibleGroup title='Direct messages'>
			{rooms.slice(4, 7).map((room) => (
				<RoomRow key={room.id} room={room} viewMode={viewMode} />
			))}
		</CollapsibleGroup>
		<CollapsibleGroup title='Discussions' defaultExpanded={false} unread={4}>
			<RoomRow room={rooms[7]} viewMode={viewMode} />
		</CollapsibleGroup>
	</SidebarSurface>
);

export const SidebarRoomList: StoryObj<typeof SidebarRoomListDemo> = {
	args: { viewMode: 'extended' },
	argTypes: {
		viewMode: {
			control: 'inline-radio',
			options: ['condensed', 'medium', 'extended'],
		},
	},
	render: (args) => <SidebarRoomListDemo {...args} />,
};

export const SearchResults: Story = {
	render: () => (
		<Box width='x280' backgroundColor='light' paddingBlock={4} elevation='2'>
			<div role='listbox' id='search-results' aria-label='Search results'>
				<ItemGroup is='ul' role='group'>
					<ItemGroupHeader is='li' aria-hidden inset='sm'>
						<ItemGroupTitle>Recent</ItemGroupTitle>
					</ItemGroupHeader>
					{rooms.slice(0, 3).map((room, index) => (
						<Item
							key={room.id}
							is='li'
							role='option'
							id={`search-results-${index}`}
							aria-selected={index === 0}
							focused={index === 0}
							inset='sm'
						>
							<ItemMedia>
								<Avatar size='x20' url={leterAvatarUrls[room.avatar]} alt='' />
							</ItemMedia>
							<RoomIcon room={room} />
							<ItemContent>
								<ItemTitle>{room.name}</ItemTitle>
							</ItemContent>
						</Item>
					))}
				</ItemGroup>
			</div>
		</Box>
	),
};

export const RoomMembers: Story = {
	render: () => (
		<Box width='x400' display='flex' flexDirection='column' rowGap='x8' borderWidth='default' borderColor='extra-light'>
			<MembersGroup title='Owners' list={members.slice(0, 1)} />
			<MembersGroup title='Moderators' list={members.slice(1, 2)} />
			<MembersGroup title='Members' list={members.slice(2)} />
		</Box>
	),
};

const files: {
	name: string;
	icon: IconProps['name'];
	author: string;
	size: string;
	date: string;
}[] = [
	{
		name: 'Q3-roadmap-review.pdf',
		icon: 'file-pdf',
		author: 'kenji',
		size: '2.4 MB',
		date: 'Sep 24',
	},
	{
		name: 'sidebar-item-spec@2x.png',
		icon: 'image',
		author: 'ana.ribeiro',
		size: '812 KB',
		date: 'Sep 22',
	},
	{
		name: 'e2e-traces-42425.zip',
		icon: 'zip',
		author: 'sbello',
		size: '18.1 MB',
		date: 'Sep 19',
	},
];

export const RoomFiles: Story = {
	render: () => (
		<Box width='x400' borderWidth='default' borderColor='extra-light'>
			<ItemGroup is='ul' aria-label='Files'>
				{files.map((file) => (
					<Item interactive key={file.name} is='li' inset='lg'>
						<ItemMedia>
							<Icon name={file.icon} size='x36' />
						</ItemMedia>
						<ItemContent>
							<ItemTitle>
								<ItemLink href={`#${file.name}`}>{file.name}</ItemLink>
							</ItemTitle>
							<ItemRow>
								<ItemDescription>
									@{file.author} · {file.size}
								</ItemDescription>
								<ItemMeta>{file.date}</ItemMeta>
							</ItemRow>
						</ItemContent>
						<ItemActions reveal='hover'>
							<IconButton size='small' icon='download' aria-label={`Download ${file.name}`} />
							<IconButton size='small' icon='kebab' aria-label={`More options for ${file.name}`} />
						</ItemActions>
					</Item>
				))}
			</ItemGroup>
		</Box>
	),
};

const MenuRow = ({
	icon,
	children,
	focused,
	variant,
	shortcut,
	checked,
}: {
	icon?: IconProps['name'];
	children: ReactNode;
	focused?: boolean;
	variant?: 'danger';
	shortcut?: string;
	checked?: boolean;
}) => (
	<Item
		role={checked === undefined ? 'menuitem' : 'menuitemradio'}
		aria-checked={checked}
		tabIndex={-1}
		inset='md'
		focused={focused}
		variant={variant}
	>
		{icon && (
			<ItemMedia variant='icon'>
				<Icon name={icon} size='x20' />
			</ItemMedia>
		)}
		<ItemContent>
			<ItemTitle>{children}</ItemTitle>
		</ItemContent>
		{shortcut && <ItemMeta>{shortcut}</ItemMeta>}
		{checked && <Icon name='check' size='x16' color='info' />}
	</Item>
);

export const MenuSections: Story = {
	render: () => (
		<Box width='x240' backgroundColor='light' paddingBlock={8} elevation='2'>
			<div role='menu' aria-label='Room options'>
				<ItemGroup role='group'>
					<ItemGroupHeader role='presentation' inset='md'>
						<ItemGroupTitle>Room</ItemGroupTitle>
					</ItemGroupHeader>
					<MenuRow icon='star' focused>
						Favorite
					</MenuRow>
					<MenuRow icon='check' shortcut='⇧ Esc'>
						Mark as read
					</MenuRow>
					<MenuRow icon='bell-off'>Mute notifications</MenuRow>
				</ItemGroup>
				<ItemDivider role='separator' />
				<ItemGroup role='group'>
					<ItemGroupHeader role='presentation' inset='md'>
						<ItemGroupTitle>Status</ItemGroupTitle>
					</ItemGroupHeader>
					<MenuRow checked>Online</MenuRow>
					<MenuRow checked={false}>Busy</MenuRow>
				</ItemGroup>
				<ItemDivider role='separator' />
				<MenuRow icon='trash' variant='danger'>
					Leave room
				</MenuRow>
			</div>
		</Box>
	),
};

export const SelectOptions: Story = {
	render: () => (
		<Box width='x280' backgroundColor='light' paddingBlock={8} elevation='2'>
			<ItemGroup is='ul' role='listbox' aria-label='Users' aria-multiselectable>
				{members.map((member, index) => (
					<Item
						key={member.username}
						is='li'
						role='option'
						aria-selected={index === 2}
						selected={index === 2}
						focused={index === 0}
						inset='md'
					>
						<ItemMedia>
							<Avatar size='x20' url={leterAvatarUrls[member.avatar]} alt='' />
						</ItemMedia>
						<ItemContent>
							<ItemTitle>
								{member.name} <ItemDescription inline>@{member.username}</ItemDescription>
							</ItemTitle>
						</ItemContent>
						{index === 2 && <Icon name='check' size='x16' color='info' />}
					</Item>
				))}
			</ItemGroup>
		</Box>
	),
};

const commands = [
	{
		command: '/invite',
		params: '@username',
		description: 'Invite one user to join this channel',
	},
	{ command: '/leave', description: 'Leave the current channel' },
	{
		command: '/invite-all-from',
		params: '#room',
		description: 'Invite all users from another room to join this channel',
	},
];

export const CommandSuggestions: Story = {
	render: () => (
		<Box width='x320' backgroundColor='light' paddingBlock={8} elevation='2'>
			<ItemGroup is='ul' role='listbox' aria-label='Commands'>
				{commands.map(({ command, params, description }, index) => (
					<Item key={command} is='li' role='option' aria-selected={index === 0} focused={index === 0} inset='md'>
						<ItemContent>
							<ItemTitle>
								{command}
								{params && <ItemDescription inline>{params}</ItemDescription>}
							</ItemTitle>
						</ItemContent>
						<ItemMeta truncate title={description}>
							{description}
						</ItemMeta>
					</Item>
				))}
			</ItemGroup>
		</Box>
	),
};

type TreeNode = {
	id: string;
	name: string;
	icon: IconProps['name'];
	iconLabel: string;
	avatar?: number;
	time: string;
	preview: string;
	unread?: number;
	mention?: boolean;
	collapsed?: boolean;
	children?: TreeNode[];
};

type UnreadSummary = { count: number; mention: boolean };

const hiddenUnread = (node: TreeNode): UnreadSummary =>
	(node.children ?? []).reduce<UnreadSummary>(
		(total, child) => {
			const nested = hiddenUnread(child);
			const own = child.unread ?? 0;

			return {
				count: total.count + own + nested.count,
				mention: total.mention || (!!own && !!child.mention) || nested.mention,
			};
		},
		{ count: 0, mention: false },
	);

const roomTree: TreeNode[] = [
	{
		id: 'engineering',
		name: 'Engineering',
		icon: 'team',
		iconLabel: 'Team',
		avatar: 2,
		time: '12:13',
		preview: 'Lia: release notes are up',
		children: [
			{
				id: 'frontend',
				name: 'frontend',
				icon: 'hashtag',
				iconLabel: 'Public channel',
				avatar: 0,
				time: '12:13',
				preview: 'Lia: tokens PR is green',
			},
			{
				id: 'backend',
				name: 'backend',
				icon: 'hashtag',
				iconLabel: 'Public channel',
				avatar: 1,
				time: '11:52',
				preview: 'Tom: migration ran clean',
				unread: 3,
			},
			{
				id: 'releases',
				name: 'releases',
				icon: 'hashtag-lock',
				iconLabel: 'Private channel',
				avatar: 3,
				time: '10:30',
				preview: 'Mia: can you tag 8.1?',
				unread: 2,
				mention: true,
			},
		],
	},
	{
		id: 'design',
		name: 'Design',
		icon: 'team',
		iconLabel: 'Team',
		avatar: 1,
		time: 'Mon',
		preview: 'Kai: new icons in review',
		collapsed: true,
		children: [
			{
				id: 'research',
				name: 'research',
				icon: 'hashtag',
				iconLabel: 'Public channel',
				avatar: 0,
				time: 'Mon',
				preview: 'Kai: interview notes',
				unread: 4,
			},
			{
				id: 'ui-reviews',
				name: 'ui-reviews',
				icon: 'hashtag-lock',
				iconLabel: 'Private channel',
				avatar: 2,
				time: 'Mon',
				preview: 'Joe: thoughts on the sidebar?',
				unread: 1,
				mention: true,
			},
		],
	},
	{
		id: 'general',
		name: 'general',
		icon: 'hashtag',
		iconLabel: 'Public channel',
		avatar: 0,
		time: '12:40',
		preview: 'Ana: lunch at 1?',
		children: [
			{
				id: 'deploy-freeze',
				name: 'Deploy freeze on Friday?',
				icon: 'thread',
				iconLabel: 'Thread',
				time: '12:02',
				preview: '4 replies · Ravi: agreed',
				unread: 1,
			},
			{
				id: 'q4-planning',
				name: 'Q4 planning',
				icon: 'discussion',
				iconLabel: 'Discussion',
				time: '09:15',
				preview: 'Discussion · 12 messages',
			},
		],
	},
	{
		id: 'support',
		name: 'support',
		icon: 'hashtag-lock',
		iconLabel: 'Private channel',
		avatar: 3,
		time: '11:05',
		preview: 'Bot: new ticket assigned',
		unread: 5,
		mention: true,
	},
];

const deepTree: TreeNode[] = [
	{
		id: 'deep-engineering',
		name: 'Engineering',
		icon: 'team',
		iconLabel: 'Team',
		avatar: 2,
		time: '12:13',
		preview: 'Lia: release notes are up',
		children: [
			{
				id: 'deep-frontend',
				name: 'frontend',
				icon: 'hashtag',
				iconLabel: 'Public channel',
				avatar: 0,
				time: '12:13',
				preview: 'Lia: tokens PR is green',
				children: [
					{
						id: 'design-system-migration',
						name: 'Design system migration',
						icon: 'discussion',
						iconLabel: 'Discussion',
						time: '11:40',
						preview: 'Discussion · 48 messages',
						children: [
							{
								id: 'tokens-rollout',
								name: 'Tokens rollout',
								icon: 'discussion',
								iconLabel: 'Discussion',
								time: '11:02',
								preview: 'Discussion · 12 messages',
								children: [
									{
										id: 'dark-contrast',
										name: 'Dark theme contrast?',
										icon: 'thread',
										iconLabel: 'Thread',
										time: '10:48',
										preview: '6 replies · Kai: fixed',
									},
									{
										id: 'release-checklist',
										name: 'Release checklist',
										icon: 'thread',
										iconLabel: 'Thread',
										time: '10:20',
										preview: '2 replies · Tom: done',
										unread: 2,
									},
								],
							},
							{
								id: 'icon-audit',
								name: 'Icon audit',
								icon: 'thread',
								iconLabel: 'Thread',
								time: '09:58',
								preview: '9 replies · Joe: 40 left',
							},
						],
					},
				],
			},
			{
				id: 'deep-releases',
				name: 'releases',
				icon: 'hashtag-lock',
				iconLabel: 'Private channel',
				avatar: 3,
				time: '10:30',
				preview: 'Mia: can you tag 8.1?',
				unread: 2,
				mention: true,
			},
		],
	},
];

type TreeViewMode = 'condensed' | 'extended';

const TreeMedia = ({ node, viewMode, depth }: { node: TreeNode; viewMode: TreeViewMode; depth: number }) => {
	if (viewMode === 'condensed' || node.avatar === undefined) {
		const size = viewMode === 'extended' ? 'x28' : 'x20';

		return (
			<ItemMedia variant={viewMode === 'condensed' ? 'icon' : 'default'}>
				{viewMode === 'condensed' ? (
					<Icon name={node.icon} size='x16' />
				) : (
					<Box
						display='flex'
						alignItems='center'
						justifyContent='center'
						width={size}
						height={size}
						borderRadius='medium'
						backgroundColor='neutral'
					>
						<Icon name={node.icon} size='x16' />
					</Box>
				)}
			</ItemMedia>
		);
	}

	return (
		<ItemMedia>
			<Avatar size={depth === 0 ? 'x36' : 'x28'} url={leterAvatarUrls[node.avatar]} alt='' />
		</ItemMedia>
	);
};

type TreeRowProps = {
	node: TreeNode;
	viewMode: TreeViewMode;
	depth: number;
	selectedId?: string;
	onSelect: (id: string) => void;
};

const TreeRow = ({ node, viewMode, depth, selectedId, onSelect }: TreeRowProps) => {
	const [expanded, setExpanded] = useState(!node.collapsed);
	const subListId = useId();
	const hidden = node.children && !expanded ? hiddenUnread(node) : { count: 0, mention: false };
	const unread = (node.unread ?? 0) + hidden.count;
	const mention = (!!node.unread && !!node.mention) || hidden.mention;
	const selected = selectedId === node.id;
	const extended = viewMode === 'extended';

	const badge = unread ? (
		<Badge variant={mention ? 'danger' : 'primary'} title={`${unread} unread messages`}>
			{unread}
		</Badge>
	) : null;

	const link = (
		<ItemTitle>
			<ItemLink
				href={`#${node.id}`}
				aria-current={selected ? 'page' : undefined}
				onClick={(event) => {
					event.preventDefault();
					onSelect(node.id);
				}}
			>
				{node.name}
			</ItemLink>
		</ItemTitle>
	);

	const row = (
		<Item is={node.children ? 'div' : 'li'} selected={selected} highlighted={!!unread}>
			{node.children && (
				<ItemDisclosure
					expanded={expanded}
					label={`${node.name} sub-items`}
					aria-controls={subListId}
					onClick={() => setExpanded((value) => !value)}
				/>
			)}
			<TreeMedia node={node} viewMode={viewMode} depth={depth} />
			<ItemContent>
				<ItemRow>
					{extended && node.avatar !== undefined && (
						<ItemIcon label={node.iconLabel}>
							<Icon name={node.icon} size='x16' />
						</ItemIcon>
					)}
					{link}
					{extended && <ItemMeta>{node.time}</ItemMeta>}
				</ItemRow>
				{extended && (
					<ItemRow>
						<ItemDescription>{node.preview}</ItemDescription>
						{badge}
					</ItemRow>
				)}
			</ItemContent>
			{!extended && badge}
		</Item>
	);

	if (!node.children) {
		return row;
	}

	return (
		<li>
			{row}
			{expanded && (
				<ItemGroup is='ul' id={subListId} aria-label={`${node.name} sub-items`} guide>
					{node.children.map((child) => (
						<TreeRow key={child.id} node={child} viewMode={viewMode} depth={depth + 1} selectedId={selectedId} onSelect={onSelect} />
					))}
				</ItemGroup>
			)}
		</li>
	);
};

const RoomTree = ({ tree, viewMode, initialSelected }: { tree: TreeNode[]; viewMode: TreeViewMode; initialSelected?: string }) => {
	const [selectedId, setSelectedId] = useState(initialSelected);

	return (
		<SidebarSurface>
			<ItemGroup is='ul' aria-label='Rooms' density={viewMode === 'extended' ? 'extended' : 'compact'}>
				{tree.map((node) => (
					<TreeRow key={node.id} node={node} viewMode={viewMode} depth={0} selectedId={selectedId} onSelect={setSelectedId} />
				))}
			</ItemGroup>
		</SidebarSurface>
	);
};

export const SubItems: StoryObj<typeof RoomTree> = {
	args: { viewMode: 'condensed' },
	argTypes: {
		viewMode: {
			control: 'inline-radio',
			options: ['condensed', 'extended'],
		},
		tree: { control: false },
		initialSelected: { control: false },
	},
	parameters: {
		docs: {
			description: {
				story:
					'A parent row leads with `ItemDisclosure`; its sub-items sit in a nested `ItemGroup` in the same `li`.\n\n' +
					'**Rules**\n' +
					'- The chevron toggles and the title opens the parent. Never make the whole row toggle when the parent has a destination of its own.\n' +
					'- A parent with no destination has no `ItemDisclosure`: its `ItemLink is="button"` toggles, with `aria-expanded` and `aria-controls`.\n' +
					"- Label the disclosure with the name of the sub-list (`Engineering rooms`), not the action, and point `aria-controls` at the nested group's `id`.\n" +
					'- Rows without sub-items keep the disclosure column, so media stay aligned. Add no spacers.\n' +
					'- Set `density` once, on the top group: `compact` for 20px media, `extended` for 36px avatars with 28px sub-item avatars. Never mix densities in one tree.\n' +
					"- A closed parent adds its children's unread to its own badge, at the highest level among them. Only the selected row gets the selected surface.\n" +
					"- Opening a parent's room leaves its sub-list as it is; selecting a child by URL or search opens its ancestors.\n" +
					"- Don't render a collapsed sub-list. Indent only by nesting an `ItemGroup`, never with margins or wrappers.",
			},
		},
	},
	render: ({ viewMode }) => <RoomTree tree={roomTree} viewMode={viewMode} initialSelected='frontend' />,
};

export const SubItemsDepth: Story = {
	parameters: {
		docs: {
			description: {
				story:
					'Each nested group indents one more step and draws its own guide from the parent disclosure.\n\n' +
					'**Rules**\n' +
					'- Depth comes from nesting. Never pass a depth or an indent.\n' +
					'- Indents are fixed per depth: `compact` 20, 32, 44, 56px; `extended` 32, 48, 64, 80px. Levels past 4 keep the level-4 indent.\n' +
					"- Level 1 steps past the disclosure, so child titles line up with the parent's; deeper levels step less.\n" +
					'- Keep the sidebar to one or two levels. Open deeper content in the room.\n' +
					'- Use `guide` wherever more than one level can be open at once. The guide assumes rows without `inset`.',
			},
		},
	},
	render: () => (
		<Box display='flex' flexDirection='column'>
			<Caption>condensed</Caption>
			<RoomTree tree={deepTree} viewMode='condensed' initialSelected='dark-contrast' />
			<Caption>extended</Caption>
			<RoomTree tree={deepTree} viewMode='extended' initialSelected='dark-contrast' />
		</Box>
	),
};

export const SubItemsLoading: Story = {
	parameters: {
		docs: {
			description: {
				story: 'While sub-items load, render `ItemSkeleton` rows inside the nested group and set `aria-busy` on it.',
			},
		},
	},
	render: () => (
		<SidebarSurface>
			<ItemGroup is='ul' aria-label='Rooms'>
				<li>
					<Item>
						<ItemDisclosure expanded label='general sub-items' aria-controls='general-sub-items' />
						<ItemMedia variant='icon'>
							<Icon name='hashtag' size='x16' />
						</ItemMedia>
						<ItemContent>
							<ItemTitle>
								<ItemLink href='#general'>general</ItemLink>
							</ItemTitle>
						</ItemContent>
					</Item>
					<ItemGroup is='ul' id='general-sub-items' aria-label='general sub-items' aria-busy guide>
						<ItemSkeleton is='li' mediaSize='x20' />
						<ItemSkeleton is='li' mediaSize='x20' />
					</ItemGroup>
				</li>
			</ItemGroup>
		</SidebarSurface>
	),
};
