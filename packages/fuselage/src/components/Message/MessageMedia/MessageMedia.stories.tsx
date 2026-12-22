import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import { Avatar } from '../../Avatar';
import { Box } from '../../Box';
import { IconButton } from '../../Button';
import { LinkButton } from '../../LinkButton';
import { avatarUrl } from '../helpers';
import Message from '../Message';
import MessageBody from '../MessageBody';
import MessageContainer from '../MessageContainer';
import MessageHeader from '../MessageHeader';
import MessageLeftContainer from '../MessageLeftContainer';
import MessageName from '../MessageName';
import MessageNameContainer from '../MessageNameContainer';
import { MessageReaction, MessageReactionCounter, MessageReactionEmoji, MessageReactions } from '../MessageReactions';
import MessageTimestamp from '../MessageTimestamp';
import { MessageToolbar, MessageToolbarItem } from '../MessageToolbar';
import MessageUsername from '../MessageUsername';
import MessageFileList from './MessageFileList';
import MessageFileListItem from './MessageFileListItem';
import MessageMediaMeta from './MessageMediaMeta';
import MessageMediaMosaic from './MessageMediaMosaic';
import MessageMediaTile from './MessageMediaTile';

export default {
	title: 'Message/MessageMedia',
	component: MessageMediaMosaic,
	subcomponents: {
		MessageMediaTile,
		MessageMediaMeta,
		MessageFileList,
		MessageFileListItem,
	},
} satisfies Meta<typeof MessageMediaMosaic>;

type Story = StoryObj<typeof MessageMediaMosaic>;

const swatch = (from: string, to: string) =>
	`data:image/svg+xml;utf8,${encodeURIComponent(
		`<svg xmlns='http://www.w3.org/2000/svg' width='400' height='300'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${from}'/><stop offset='1' stop-color='${to}'/></linearGradient></defs><rect width='400' height='300' fill='url(#g)'/></svg>`,
	)}`;

const images = [
	swatch('#156ff5', '#9ccbff'),
	swatch('#e4304a', '#ffc1c9'),
	swatch('#10b981', '#c0f6e4'),
	swatch('#f5a623', '#ffecad'),
	swatch('#7c3aed', '#edd0f7'),
	swatch('#0f766e', '#99f6e4'),
	swatch('#334155', '#94a3b8'),
];

// as wide as the app's, which is wider than the small tiles
const tileToolbar = (
	<MessageToolbar>
		<MessageToolbarItem icon='emoji' aria-label='Smile' />
		<MessageToolbarItem icon='star' aria-label='Star' />
		<MessageToolbarItem icon='add-reaction' aria-label='Add reaction' />
		<MessageToolbarItem icon='quote' aria-label='Quote' />
		<MessageToolbarItem icon='thread' aria-label='Reply in thread' />
		<MessageToolbarItem icon='arrow-forward' aria-label='Forward' />
		<MessageToolbarItem icon='kebab' aria-label='More' />
	</MessageToolbar>
);

const AlbumMessage = ({ children }: { children: React.ReactNode }) => (
	<Message>
		<MessageLeftContainer>
			<Avatar alt='' url={avatarUrl} size='x36' />
		</MessageLeftContainer>
		<MessageContainer>
			<MessageHeader>
				<MessageNameContainer>
					<MessageName>Haylie George</MessageName> <MessageUsername>@haylie.george</MessageUsername>
				</MessageNameContainer>
				<MessageTimestamp>12:00 PM</MessageTimestamp>
			</MessageHeader>
			{children}
		</MessageContainer>
	</Message>
);

// the app renders its own component per image, which renders the tile
const AlbumImage = ({ src, index }: { src: string; index: number }) => (
	<MessageMediaTile src={src} alt={`Offsite ${index + 1}`} toolbar={tileToolbar} onPress={action('open')} />
);

export const Album: Story = {
	render: () => (
		<AlbumMessage>
			<MessageBody>Team offsite, day 1. Grouped so they don&apos;t flood the room.</MessageBody>
			<MessageMediaMosaic
				variant='desktop'
				aria-label='Album, 7 images'
				overflowLabel={(alt, count) => (alt ? `${alt}, ${count} more` : `${count} more`)}
			>
				{images.map((src, index) => (
					<AlbumImage key={src} src={src} index={index} />
				))}
			</MessageMediaMosaic>
			<MessageMediaMeta icon='image' action={<LinkButton>Download all</LinkButton>}>
				7 images · 18.2 MB
			</MessageMediaMeta>
			<MessageReactions>
				<MessageReaction title='rocket' mine>
					<MessageReactionEmoji name='rocket'>🚀</MessageReactionEmoji>
					<MessageReactionCounter counter={2} />
				</MessageReaction>
			</MessageReactions>
		</AlbumMessage>
	),
};

export const AlbumSizes: Story = {
	render: () => (
		<>
			{[1, 2, 3, 4].map((count) => (
				<MessageMediaMosaic key={count} variant='desktop'>
					{images.slice(0, count).map((src, index) => (
						<MessageMediaTile key={src} src={src} alt={`Offsite ${index + 1}`} />
					))}
				</MessageMediaMosaic>
			))}
		</>
	),
};

export const AlbumCompact: Story = {
	render: () => (
		<Box width={390}>
			<AlbumMessage>
				<MessageBody>Team offsite, day 1.</MessageBody>
				<MessageMediaMosaic variant='compact' aria-label='Album, 7 images'>
					{images.map((src, index) => (
						<MessageMediaTile key={src} src={src} alt={`Offsite ${index + 1}`} onPress={action('open')} />
					))}
				</MessageMediaMosaic>
				<MessageMediaMeta icon='image'>7 images · 18.2 MB</MessageMediaMeta>
			</AlbumMessage>
		</Box>
	),
};

export const Files: Story = {
	render: () => (
		<AlbumMessage>
			<MessageBody>Documents for the review, in one place.</MessageBody>
			<MessageFileList>
				<MessageFileListItem
					icon='file-pdf'
					iconBackground='danger'
					title='Q3 report.pdf'
					subtitle='PDF · 2.4 MB'
					actions={<IconButton size='small' icon='download' aria-label='Download Q3 report.pdf' />}
				/>
				<MessageFileListItem
					icon='file-sheets'
					iconBackground='success'
					title='Budget 2027.xlsx'
					subtitle='XLSX · 860 KB'
					actions={<IconButton size='small' icon='download' aria-label='Download Budget 2027.xlsx' />}
				/>
				<MessageFileListItem
					icon='file-generic'
					iconBackground='info'
					title='Album mockups.fig'
					subtitle='FIG · 14.1 MB'
					actions={<IconButton size='small' icon='download' aria-label='Download Album mockups.fig' />}
				/>
			</MessageFileList>
		</AlbumMessage>
	),
};

export const Tile: Story = {
	render: () => (
		<Box display='flex' style={{ gap: 16 }}>
			{[
				<MessageMediaTile key='default' src={images[0]} alt='Default' onPress={action('open')} />,
				<MessageMediaTile key='loading' alt='Loading' />,
				<MessageMediaTile key='overflow' src={images[1]} alt='Overflow' overflowCount={3} onPress={action('open')} />,
				<MessageMediaTile key='toolbar' src={images[2]} alt='With toolbar' toolbar={tileToolbar} onPress={action('open')} />,
			].map((tile) => (
				<Box key={tile.key} width={160} height={120}>
					{tile}
				</Box>
			))}
		</Box>
	),
};
