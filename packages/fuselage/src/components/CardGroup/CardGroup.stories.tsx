import type { Meta, StoryObj } from '@storybook/react';

import CardGroup from './CardGroup.js';
import { Badge } from '../Badge/index.js';
import { Box } from '../Box/index.js';
import { Button, IconButton } from '../Button/index.js';
import type { CardProps } from '../Card/index.js';
import { Card, CardBody, CardCol, CardControls, CardHeader, CardRow, CardTitle } from '../Card/index.js';
import { Icon } from '../Icon/index.js';
import { Tag } from '../Tag/index.js';

export default {
	title: 'Containers/CardGroup',
	component: CardGroup,
	parameters: {
		docs: {
			description: {
				component:
					'Arranges Cards together with consistent spacing.\n\n' +
					'**Rules**\n' +
					'- Vertical card groups use an 8px gap between cards; horizontal card groups use a 16px gap.',
			},
		},
		backgrounds: { default: 'dark' },
		layout: 'padded',
		controls: { hideNoControlsWarning: true },
	},
	argTypes: {
		align: {
			control: 'select',
			options: ['start', 'center', 'end'],
			description: 'Cross-axis alignment of the cards. Defaults to `start`.',
			table: { category: 'Layout', defaultValue: { summary: 'start' } },
		},
		stretch: {
			control: 'boolean',
			description: 'Stretches the cards to fill the available space.',
			table: { category: 'Layout' },
		},
		wrap: {
			control: 'boolean',
			description: 'Allows the cards to wrap onto multiple lines.',
			table: { category: 'Layout' },
		},
		vertical: {
			control: 'boolean',
			description: 'Stacks the cards in a column instead of a row.',
			table: { category: 'Layout' },
		},
		children: {
			control: false,
			description: 'Card items rendered inside the group.',
			table: { category: 'Content' },
		},
	},
} satisfies Meta<typeof CardGroup>;

type Story = StoryObj<typeof CardGroup>;

const CardItem = (props: CardProps) => (
	<Card {...props}>
		<CardHeader>
			<Icon name='address-book' size='x24' />
			<CardTitle info='Heading info'>Heading</CardTitle>
		</CardHeader>
		<CardBody>
			Lorem ipsum dolor sit amet. In adipisci consequatur qui laudantium rem praesentium earum ut consectetur. Lorem ipsum dolor sit amet.
			In adipisci consequatur qui laudantium rem praesentium earum ut consectetur.
		</CardBody>
		<CardControls>
			<Button size='medium' variant='primary'>
				Button
			</Button>
			<Button size='medium'>Button</Button>
		</CardControls>
	</Card>
);

export const Default: Story = {
	render: (args) => (
		<CardGroup {...args}>
			{Array.from(new Array(9)).map((_, index) => (
				// The cell sizes the card, which fills it both ways
				<Box key={index} display='grid' width='x260'>
					<CardItem />
				</Box>
			))}
		</CardGroup>
	),
};

export const Wrap: Story = {
	...Default,
	args: {
		wrap: true,
	},
};

export const WrapAlignCenter: Story = {
	...Default,
	args: {
		wrap: true,
		align: 'center',
	},
};

export const WrapStretch: Story = {
	...Default,
	args: {
		wrap: true,
		stretch: true,
	},
};

export const VerticalWithHorizontalCard: Story = {
	render: (args) => (
		<CardGroup vertical stretch {...args}>
			{Array.from(new Array(9)).map((_, index) => (
				<Box key={index} display='grid' width='full'>
					<Card horizontal clickable>
						<CardRow>
							<Icon name='document-eye' size='x24' />
							<CardCol>
								<CardTitle variant='h3'>Heading 3</CardTitle>
								<CardBody>Lorem ipsum dolor sit amet.</CardBody>
							</CardCol>
						</CardRow>
						<CardControls>
							<Badge small variant='primary' />
							<Tag>Card tag</Tag>
							<IconButton icon='menu' size='small' aria-label='menu' />
						</CardControls>
					</Card>
				</Box>
			))}
		</CardGroup>
	),
};
