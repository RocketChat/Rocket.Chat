import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import Scrollable from './Scrollable.js';
import { Box } from '../Box/index.js';
import { Tile, type TileProps } from '../Tile/index.js';

export default {
	title: 'Layout/Scrollable',
	component: Scrollable,
	argTypes: {
		horizontal: {
			control: 'boolean',
			description: 'Forces horizontal-only scrolling (`overflow-x: auto`).',
			table: { category: 'Direction' },
		},
		vertical: {
			control: 'boolean',
			description: 'Forces vertical-only scrolling (`overflow-y: auto`).',
			table: { category: 'Direction' },
		},
		smooth: {
			control: 'boolean',
			description: 'Enables smooth scrolling behavior.',
			table: { category: 'Behavior' },
		},
		onScrollContent: {
			control: false,
			description: 'Called with which edges (top/bottom/left/right) are currently touching whenever the scroll position settles.',
			table: { category: 'Events' },
		},
		children: {
			control: false,
			description: 'Scrollable content; receives the scroll container styling and scroll handler via `BoxTransforms`.',
			table: { category: 'Content' },
		},
	},
} satisfies Meta<typeof Scrollable>;

type Story = StoryObj<typeof Scrollable>;

// A tile sized by the Box styling props it is handed, as the content that scrolls
const FlushTile = (props: Omit<TileProps, 'flush'>) => <Tile flush {...props} />;

export const Default: Story = {
	render: () => (
		<Scrollable>
			<Box is={FlushTile} maxWidth='100%' height={100}>
				<Box width='200%' height='1000%' />
			</Box>
		</Scrollable>
	),
};

export const HorizontalScrolling: Story = {
	render: () => (
		<Scrollable horizontal>
			<Box is={FlushTile} maxWidth='100%'>
				<Box width='200%' height={100} />
			</Box>
		</Scrollable>
	),
};

export const VerticalScrolling: Story = {
	render: () => (
		<Scrollable vertical>
			<Box is={FlushTile} height={100}>
				<Box height='1000%' />
			</Box>
		</Scrollable>
	),
};

export const SmoothScrolling: Story = {
	render: () => (
		<Scrollable smooth>
			<Box is={FlushTile} height={100}>
				<Box height='1000%' />
			</Box>
		</Scrollable>
	),
};

export const OnScrollContentEvent: Story = {
	render: () => (
		<Scrollable onScrollContent={action('scrollContent')}>
			<Box is={FlushTile} height={100}>
				<Box height='1000%' />
			</Box>
		</Scrollable>
	),
};
