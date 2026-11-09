import type { Decorator, Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';

import Stepper, { type StepperProps } from './Stepper.js';
import StepperButton from './StepperButton.js';
import StepperValue from './StepperValue.js';
import { Box } from '../Box/index.js';
import { IconButton } from '../Button/index.js';
import { ButtonGroup } from '../ButtonGroup/index.js';

export default {
	title: 'Inputs/Stepper',
	component: Stepper,
	subcomponents: { StepperButton, StepperValue },
	tags: ['status:experimental'],
	parameters: {
		docs: {
			description: {
				component:
					'Fuses the buttons that step a value back and forth with the value itself into a single control: zoom out, `125%`, zoom in. It shares the look of `SplitButton`: no gap between segments and group-level rounded corners. The buttons are solid secondary buttons, and the value sits on the translucent `SplitButton` fill between them.\n\n' +
					'**Parts**\n' +
					'- `Stepper`: the group. Its `size` (`small` 28px, `medium` 32px, `large` 40px) applies to every segment.\n' +
					'- `StepperButton`: a secondary icon button that moves the value one step. A disabled one drops its fill and blends into the value.\n' +
					"- `StepperValue`: the value, shown between the buttons in a segment of fixed width, so the buttons stay put as the value changes. `width='narrow'` (default) fits `125%`; `width='wide'` fits `Page 10 of 12`. A longer value is cut with an ellipsis.\n\n" +
					'**Accessibility**\n' +
					'- The group is announced with its name when focus enters it, and Tab moves between the buttons; the value is not a tab stop.\n' +
					'- The value describes every button, so focusing "Zoom in" reads "Zoom in, button, 125%".\n' +
					'- The value is a polite live region: pressing a button announces the new value without moving focus.\n' +
					'- A button that reaches its limit while it has the focus disables and hands the focus to the nearest enabled button of the group, so the focus never drops to the page.\n\n' +
					'**Rules**\n' +
					'- Name the group with `aria-label` (or `aria-labelledby`): "Zoom", "Pages", "Playback speed".\n' +
					'- Name each button by its action ("Zoom out", "Next page"), never by its icon ("Minus").\n' +
					'- Write the value the way it should be read: "Page 3 of 12" rather than "3/12".\n' +
					'- Set `disabled` on a button when its limit is reached, rather than hiding it.\n' +
					"- Set `aria-live='off'` on a `StepperValue` that also changes on its own (a timer, a value driven by a gesture), so it is not announced on every change.\n" +
					'- One `StepperValue` per group, between the buttons.',
			},
		},
	},
} satisfies Meta<typeof Stepper>;

type Story = StoryObj<typeof Stepper>;

// Surface behind the stories so the translucent fill reads in both themes.
const withLightSurface: Decorator<StepperProps> = (Story) => (
	<Box backgroundColor='light' padding='x16'>
		<Story />
	</Box>
);

const useSteps = (initial: number, { min, max, step }: { min: number; max: number; step: number }) => {
	const [value, setValue] = useState(initial);

	return {
		value,
		atMin: value <= min,
		atMax: value >= max,
		back: () => setValue((value) => Math.max(min, value - step)),
		forward: () => setValue((value) => Math.min(max, value + step)),
	};
};

export const Default: Story = {
	decorators: [withLightSurface],
	render: function Render() {
		const zoom = useSteps(125, { min: 50, max: 200, step: 25 });

		return (
			<Stepper aria-label='Zoom'>
				<StepperButton icon='h-bar' aria-label='Zoom out' disabled={zoom.atMin} onPress={zoom.back} />
				<StepperValue>{zoom.value}%</StepperValue>
				<StepperButton icon='plus' aria-label='Zoom in' disabled={zoom.atMax} onPress={zoom.forward} />
			</Stepper>
		);
	},
};

export const Sizes: Story = {
	decorators: [withLightSurface],
	render: () => (
		<Box display='flex' alignItems='center' gap='x16'>
			{(['small', 'medium', 'large'] as const).map((size) => (
				<Stepper key={size} size={size} aria-label={`Zoom, ${size}`}>
					<StepperButton icon='h-bar' aria-label='Zoom out' />
					<StepperValue>125%</StepperValue>
					<StepperButton icon='plus' aria-label='Zoom in' />
				</Stepper>
			))}
		</Box>
	),
	parameters: {
		docs: {
			description: {
				story:
					'Every segment follows the size of the group. There is no size below `small` (28px), so the buttons stay comfortable touch targets.',
			},
		},
	},
};

export const AtTheLimits: Story = {
	decorators: [withLightSurface],
	render: () => (
		<Box display='flex' alignItems='center' gap='x16'>
			<Stepper aria-label='Zoom, at the minimum'>
				<StepperButton icon='h-bar' aria-label='Zoom out' disabled />
				<StepperValue>50%</StepperValue>
				<StepperButton icon='plus' aria-label='Zoom in' />
			</Stepper>
			<Stepper aria-label='Zoom, at the maximum'>
				<StepperButton icon='h-bar' aria-label='Zoom out' />
				<StepperValue>200%</StepperValue>
				<StepperButton icon='plus' aria-label='Zoom in' disabled />
			</Stepper>
		</Box>
	),
	parameters: {
		docs: {
			description: {
				story:
					'A disabled button is dimmed, ignores presses and leaves the tab order. When the focused button reaches its limit, the focus moves to the nearest enabled button of the group.',
			},
		},
	},
};

export const Pagination: Story = {
	decorators: [withLightSurface],
	render: function Render() {
		const page = useSteps(3, { min: 1, max: 12, step: 1 });

		return (
			<Stepper size='medium' aria-label='Pages'>
				<StepperButton icon='chevron-left' aria-label='Previous page' disabled={page.atMin} onPress={page.back} />
				<StepperValue width='wide'>Page {page.value} of 12</StepperValue>
				<StepperButton icon='chevron-right' aria-label='Next page' disabled={page.atMax} onPress={page.forward} />
			</Stepper>
		);
	},
	parameters: {
		docs: {
			description: {
				story: 'The chevrons are directional icons: in right-to-left layouts they mirror along with the order of the segments.',
			},
		},
	},
};

export const SearchResults: Story = {
	decorators: [withLightSurface],
	render: function Render() {
		const result = useSteps(2, { min: 1, max: 7, step: 1 });

		return (
			<Stepper size='small' aria-label='Search results'>
				<StepperButton icon='chevron-up' aria-label='Previous result' disabled={result.atMin} onPress={result.back} />
				<StepperValue>{result.value} of 7</StepperValue>
				<StepperButton icon='chevron-down' aria-label='Next result' disabled={result.atMax} onPress={result.forward} />
			</Stepper>
		);
	},
};

export const PlaybackSpeed: Story = {
	decorators: [withLightSurface],
	render: function Render() {
		const speed = useSteps(1.5, { min: 0.5, max: 2, step: 0.25 });

		return (
			<Stepper size='small' aria-label='Playback speed'>
				<StepperButton icon='h-bar' aria-label='Slower' disabled={speed.atMin} onPress={speed.back} />
				<StepperValue>{speed.value}×</StepperValue>
				<StepperButton icon='plus' aria-label='Faster' disabled={speed.atMax} onPress={speed.forward} />
			</Stepper>
		);
	},
};

export const ImageViewerControls: Story = {
	decorators: [withLightSurface],
	render: function Render() {
		const zoom = useSteps(100, { min: 100, max: 400, step: 50 });

		return (
			<ButtonGroup aria-label='Image controls'>
				<Stepper size='small' aria-label='Zoom'>
					<StepperButton icon='h-bar' aria-label='Zoom out' disabled={zoom.atMin} onPress={zoom.back} />
					<StepperValue>{zoom.value}%</StepperValue>
					<StepperButton icon='plus' aria-label='Zoom in' disabled={zoom.atMax} onPress={zoom.forward} />
				</Stepper>
				<IconButton variant='secondary' size='small' icon='cross' aria-label='Close gallery' />
			</ButtonGroup>
		);
	},
	parameters: {
		docs: {
			description: {
				story:
					'The controls of an image viewer: a `Stepper` for the zoom, laid out in a `ButtonGroup` next to a standalone close button. Only the stepper is fused; the group keeps its gap between controls.',
			},
		},
	},
};
