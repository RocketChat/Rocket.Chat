import { Icon } from '@rocket.chat/fuselage';
import type { Meta, StoryObj } from '@storybook/react';

import FileGroupItemFrame from './FileGroupItemFrame';
import FileGroupMosaic from './FileGroupMosaic';
import FileGroupTileBadge from './FileGroupTileBadge';
import FileGroupTileBadges from './FileGroupTileBadges';
import FileGroupTileOverflow from './FileGroupTileOverflow';

export default {
	component: FileGroupMosaic,
	parameters: {
		layout: 'padded',
	},
} satisfies Meta<typeof FileGroupMosaic>;

type Story = StoryObj<typeof FileGroupMosaic>;

const tiles = (aspectRatios: number[]) =>
	aspectRatios.map((aspectRatio, index) => (
		<FileGroupItemFrame key={index} variant='tile' aspectRatio={aspectRatio}>
			<Icon name='image' size='x32' />
		</FileGroupItemFrame>
	));

const mosaic = (aspectRatios: number[]) => <FileGroupMosaic aspectRatios={aspectRatios}>{tiles(aspectRatios)}</FileGroupMosaic>;

export const OneImageAtItsOwnSize: Story = {
	render: () => (
		<FileGroupMosaic aspectRatios={[1.5]}>
			<FileGroupItemFrame variant='tile' aspectRatio={1.5} maxWidth={240}>
				<Icon name='image' size='x32' />
			</FileGroupItemFrame>
		</FileGroupMosaic>
	),
};

export const TwoLandscapes: Story = { render: () => mosaic([1.5, 1.33]) };

export const PortraitBesideLandscape: Story = { render: () => mosaic([0.75, 1.78]) };

export const ThreeMixed: Story = { render: () => mosaic([1.5, 0.75, 1]) };

export const FourSquares: Story = { render: () => mosaic([1, 1, 1, 1]) };

export const PanoramaAndScreenshots: Story = { render: () => mosaic([2.5, 0.5, 0.5, 1.33]) };

export const WithFilesLeftOut: Story = {
	render: () => (
		<FileGroupMosaic aspectRatios={[1, 1, 1, 1]}>
			{tiles([1, 1, 1])}
			<FileGroupItemFrame variant='tile'>
				<Icon name='image' size='x32' />
				<FileGroupTileOverflow count={5} onClick={() => undefined} />
			</FileGroupItemFrame>
		</FileGroupMosaic>
	),
};

export const WithBadgesAndHighlight: Story = {
	render: () => (
		<FileGroupMosaic aspectRatios={[1.33, 1.33]}>
			<FileGroupItemFrame variant='tile' aspectRatio={1.33} highlighted>
				<Icon name='image' size='x32' />
			</FileGroupItemFrame>
			<FileGroupItemFrame variant='tile' aspectRatio={1.33}>
				<Icon name='image' size='x32' />
				<FileGroupTileBadges>
					<FileGroupTileBadge icon='info' label='Login screen on staging' />
					<FileGroupTileBadge icon='emoji' label='2 reactions' count={2} />
				</FileGroupTileBadges>
			</FileGroupItemFrame>
		</FileGroupMosaic>
	),
};
