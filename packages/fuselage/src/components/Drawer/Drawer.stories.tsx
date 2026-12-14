import type { Meta, StoryObj } from '@storybook/react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { action } from 'storybook/actions';

import { Box } from '../Box';
import { Button } from '../Button';
import { ButtonGroup } from '../ButtonGroup';
import { Drawer, type DrawerProps } from './index';

export default {
	title: 'Containers/Drawer',
	component: Drawer,
	parameters: {
		layout: 'fullscreen',
		docs: {
			description: {
				component:
					'A panel attached to the start or the end edge of its container, which slides in when it opens and out when it closes.\n\n' +
					'- `overlay` lays it over the content as a modal dialog: it takes the focus, keeps it inside while open, closes on Escape or a press on the backdrop, and gives the focus back when it closes. It covers its nearest positioned ancestor, so put it in one.\n' +
					'- `inline` places it beside the content, which takes back its room as it closes. Give it a `role` (`navigation`, `complementary`, `region`) and a label when it is a landmark.\n\n' +
					'The drawer is as wide as what it holds. Once it has closed, its content leaves the tab order and the accessibility tree. With reduced motion, it opens and closes at once.',
			},
		},
	},
	argTypes: {
		type: { control: 'inline-radio', options: ['overlay', 'inline'] },
		position: { control: 'inline-radio', options: ['start', 'end'] },
	},
} satisfies Meta<typeof Drawer>;

type Story = StoryObj<typeof Drawer>;

const Panel = ({ children }: { children?: ReactNode }) => (
	<Box width='x280' height='full' backgroundColor='tint' padding='x16'>
		<ButtonGroup vertical stretch>
			<Button>First action</Button>
			<Button>Second action</Button>
			{children}
		</ButtonGroup>
	</Box>
);

const Shell = ({
	drawer,
	position,
	onToggle,
	open,
}: {
	drawer: ReactNode;
	position: DrawerProps['position'];
	onToggle: () => void;
	open: boolean;
}) => (
	<Box position='relative' display='flex' height='100vh' overflow='hidden' flexDirection={position === 'end' ? 'row-reverse' : 'row'}>
		{drawer}
		<Box flexGrow={1} backgroundColor='light' padding='x24'>
			<Button aria-expanded={open} onClick={onToggle}>
				{open ? 'Close the drawer' : 'Open the drawer'}
			</Button>
		</Box>
	</Box>
);

const Toggle = (args: DrawerProps) => {
	const [open, setOpen] = useState(args.open);
	const onOpenChange = (next: boolean) => {
		action('onOpenChange')(next);
		setOpen(next);
	};

	return (
		<Shell
			position={args.position}
			open={open}
			onToggle={() => setOpen(!open)}
			drawer={
				<Drawer {...args} open={open} onOpenChange={onOpenChange}>
					<Panel>
						<Button onClick={() => onOpenChange(false)}>Close</Button>
					</Panel>
				</Drawer>
			}
		/>
	);
};

export const Overlay: Story = {
	args: { 'type': 'overlay', 'position': 'start', 'open': true, 'aria-label': 'Navigation' },
	render: (args) => <Toggle {...args} />,
};

export const OverlayAtTheEnd: Story = {
	args: { 'type': 'overlay', 'position': 'end', 'open': true, 'aria-label': 'Details' },
	render: (args) => <Toggle {...args} />,
};

export const Inline: Story = {
	args: { 'type': 'inline', 'position': 'start', 'open': true, 'role': 'navigation', 'aria-label': 'Navigation' },
	render: (args) => <Toggle {...args} />,
};

export const InlineAtTheEnd: Story = {
	args: { type: 'inline', position: 'end', open: true },
	render: (args) => <Toggle {...args} />,
};

export const Closed: Story = {
	args: { type: 'inline', position: 'start', open: false },
	render: (args) => <Toggle {...args} />,
};
