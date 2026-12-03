import type { Meta, StoryObj } from '@storybook/react';
import type { ReactNode } from 'react';
import { action } from 'storybook/actions';

import MessageFileGroupMosaic from './MessageFileGroupMosaic';
import MessageFileGroupTile from './MessageFileGroupTile';
import { IconButton } from '../../Button';
import { ButtonGroup } from '../../ButtonGroup';
import { Icon } from '../../Icon';
import { Stack } from '../../Stack';
import { Tag } from '../../Tag';
import { Text } from '../../Text';
import Message from '../Message';
import MessageBody from '../MessageBody';
import MessageContainer from '../MessageContainer';
import {
	MessageGenericPreview,
	MessageGenericPreviewContent,
	MessageGenericPreviewDescription,
	MessageGenericPreviewIcon,
	MessageGenericPreviewTitle,
} from '../MessageGenericPreview';
import MessageHeader from '../MessageHeader';
import MessageName from '../MessageName';
import MessageNameContainer from '../MessageNameContainer';
import MessageTimestamp from '../MessageTimestamp';
import { MessageToolbar, MessageToolbarItem, MessageToolbarWrapper } from '../MessageToolbar';
import MessageUsername from '../MessageUsername';

export default {
	title: 'Message/MessageFileGroup',
	component: MessageFileGroupMosaic,
	subcomponents: { MessageFileGroupTile },
	parameters: {
		docs: {
			description: {
				component:
					'The files a user sent in a row, shown together in one message.\n\n' +
					'- `MessageFileGroupMosaic` lays out `MessageFileGroupTile`s in rows that fill its width, up to three per row; the tiles of a row share one height, so each keeps its shape. Give it the ratio of each tile, in order.\n' +
					'- A tile holds an `img`, a `video` or a `button` wrapping either, which it fills and crops. It can draw how many files are left out, carry `Tag` badges, and hold a `MessageToolbarWrapper` with the actions on the file.\n' +
					'- The header, the list of other files and the spacing between them are composed from `Stack`, `Text`, `ButtonGroup` and `MessageGenericPreview`.',
			},
		},
	},
	decorators: [
		(storyFn: () => ReactNode) => (
			<Message>
				<MessageContainer>
					<MessageHeader>
						<MessageNameContainer>
							<MessageName>Haylie George</MessageName> <MessageUsername>@haylie.george</MessageUsername>
						</MessageNameContainer>
						<MessageTimestamp>12:00 PM</MessageTimestamp>
					</MessageHeader>
					<MessageBody>{storyFn()}</MessageBody>
				</MessageContainer>
			</Message>
		),
	],
} satisfies Meta<typeof MessageFileGroupMosaic>;

type Story = StoryObj<typeof MessageFileGroupMosaic>;

const picture = (aspectRatio: number) =>
	`data:image/svg+xml,${encodeURIComponent(
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.round(aspectRatio * 100)} 100"><rect width="100%" height="100%" fill="#d7e3f7"/><circle cx="50%" cy="50%" r="20" fill="#1d74f5"/></svg>`,
	)}`;

const group = (count: number, children: ReactNode) => (
	<Stack direction='column' align='start' gap='x4' role='group' aria-label={`${count} files from Haylie George`}>
		<Stack direction='row' align='center' gap='x4'>
			<Text fontScale='c1' color='hint' truncate>
				{count} files
			</Text>
			<ButtonGroup small>
				<IconButton size='mini' icon='chevron-down' title='Collapse' onClick={action('collapse')} />
				<IconButton size='mini' icon='cloud-arrow-down' title='Download all' onClick={action('download-all')} />
			</ButtonGroup>
		</Stack>
		{children}
	</Stack>
);

const tile = (aspectRatio: number, index: number) => (
	<MessageFileGroupTile key={index} aspectRatio={aspectRatio}>
		<button type='button' aria-label={`Photo ${index + 1}`} onClick={action('open')}>
			<img src={picture(aspectRatio)} alt='' />
		</button>
	</MessageFileGroupTile>
);

const mosaic = (aspectRatios: number[]) =>
	group(aspectRatios.length, <MessageFileGroupMosaic aspectRatios={aspectRatios}>{aspectRatios.map(tile)}</MessageFileGroupMosaic>);

const files = (names: string[]) => (
	<Stack direction='column' gap='x4' role='list'>
		{names.map((name) => (
			<div key={name} role='listitem'>
				<MessageGenericPreview>
					<MessageGenericPreviewContent thumb={<MessageGenericPreviewIcon name='attachment-file' type='pdf' />}>
						<MessageGenericPreviewTitle>{name}</MessageGenericPreviewTitle>
						<MessageGenericPreviewDescription>1.2 MB</MessageGenericPreviewDescription>
					</MessageGenericPreviewContent>
				</MessageGenericPreview>
			</div>
		))}
	</Stack>
);

export const Default: Story = {
	render: () =>
		group(
			5,
			<>
				<MessageFileGroupMosaic aspectRatios={[1.5, 0.75, 1.33]}>{[1.5, 0.75, 1.33].map(tile)}</MessageFileGroupMosaic>
				{files(['qa-report.pdf', 'release-notes.pdf'])}
			</>,
		),
};

export const OneImageAtItsOwnSize: Story = {
	render: () =>
		group(
			1,
			<MessageFileGroupMosaic aspectRatios={[1.5]}>
				<MessageFileGroupTile aspectRatio={1.5} naturalWidth={240}>
					<button type='button' aria-label='Photo 1' onClick={action('open')}>
						<img src={picture(1.5)} alt='' />
					</button>
				</MessageFileGroupTile>
			</MessageFileGroupMosaic>,
		),
};

export const TwoLandscapes: Story = { render: () => mosaic([1.5, 1.33]) };

export const FourSquares: Story = { render: () => mosaic([1, 1, 1, 1]) };

export const PanoramaAndPortraits: Story = { render: () => mosaic([2.5, 0.75, 0.75, 0.75]) };

export const TwoTallPortraits: Story = { render: () => mosaic([0.5, 0.5]) };

export const WithFilesLeftOut: Story = {
	render: () =>
		group(
			9,
			<MessageFileGroupMosaic aspectRatios={[1, 1, 1, 1]}>
				{[1, 1, 1].map(tile)}
				<MessageFileGroupTile aspectRatio={1} overflowCount={6}>
					<button type='button' aria-label='Show 6 more files' onClick={action('show-more')}>
						<img src={picture(1)} alt='' />
					</button>
				</MessageFileGroupTile>
			</MessageFileGroupMosaic>,
		),
};

export const WithBadgesAndHighlight: Story = {
	render: () =>
		group(
			2,
			<MessageFileGroupMosaic aspectRatios={[1.33, 1.33]}>
				<MessageFileGroupTile aspectRatio={1.33} highlighted>
					<img src={picture(1.33)} alt='' />
				</MessageFileGroupTile>
				<MessageFileGroupTile
					aspectRatio={1.33}
					badges={
						<>
							<Tag role='img' icon={<Icon name='info' size='x16' />} title='Login screen on staging' aria-label='Login screen on staging' />
							<Tag role='img' icon={<Icon name='emoji' size='x16' />} aria-label='2 reactions'>
								2
							</Tag>
						</>
					}
				>
					<img src={picture(1.33)} alt='' />
				</MessageFileGroupTile>
			</MessageFileGroupMosaic>,
		),
};

export const WithFileActions: Story = {
	render: () =>
		group(
			2,
			<MessageFileGroupMosaic aspectRatios={[1.5, 1.5]}>
				<MessageFileGroupTile aspectRatio={1.5}>
					<img src={picture(1.5)} alt='' />
					<MessageToolbarWrapper visible>
						<MessageToolbar aria-label='File actions'>
							<MessageToolbarItem icon='kebab' title='More' onClick={action('more')} />
						</MessageToolbar>
					</MessageToolbarWrapper>
				</MessageFileGroupTile>
				{tile(1.5, 1)}
			</MessageFileGroupMosaic>,
		),
};
