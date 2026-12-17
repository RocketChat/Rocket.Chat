import type { Decorator, Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';

import { Box } from '../Box/index.js';
import { IconButton } from '../Button/index.js';
import { StepperButton, StepperValue } from '../Stepper/index.js';
import StepperCollapsed, { type StepperCollapsedProps } from './StepperCollapsed.js';

export default {
	title: 'Inputs/StepperCollapsed',
	component: StepperCollapsed,
	tags: ['status:experimental'],
	parameters: {
		docs: {
			description: {
				component:
					'A `Stepper` folded into a single secondary icon button until it is needed. Pressing the button unfolds the stepper in its place in 130ms, growing from the button, with an optional control before it, such as a button that resets the value.\n\n' +
					'**Layout**\n' +
					'- Expanding grows the control from the width of the button to the width of the extra control and the stepper together, and pushes whatever sits after it in the layout. The growth goes toward the inline end.\n' +
					'- Place it where that growth has room, such as at the end of a toolbar, or reserve the expanded width, so the controls around it do not jump.\n\n' +
					'**Accessibility**\n' +
					'- The button is announced with the name of the stepper and as collapsed: "Zoom, collapsed, button".\n' +
					'- Pressing it moves the focus to the step-up button of the stepper ("Zoom in"), or to the step-down button when step-up is disabled, so the focus never drops to the page. The page does not scroll to the focused button.\n' +
					'- When the caller folds the stepper back while the focus is inside it, the focus returns to the button, again without scrolling the page.\n' +
					'- The folded part leaves the tab order and the accessibility tree as soon as it folds.\n' +
					'- The transition is skipped when the system asks for reduced motion.\n\n' +
					'**Rules**\n' +
					'- Name it with `aria-label` ("Zoom"): the button and the stepper share the name.\n' +
					'- Keep `expanded` in the caller: the button only asks to expand, and the caller decides when to fold the stepper back, such as when the value is reset.\n' +
					'- Put the step-down button first and the step-up button last among the children, as in `Stepper`: the last one takes the focus.\n' +
					'- Disable it when no step is possible, instead of hiding it or letting it expand into a stepper whose buttons are all disabled.\n' +
					'- Pick an icon that stands for the whole control (`magnifier` for a zoom), not for one of its steps.\n' +
					'- Give the `extra` control the same `size` as the stepper and a name of its own ("Reset zoom").',
			},
		},
	},
} satisfies Meta<typeof StepperCollapsed>;

type Story = StoryObj<typeof StepperCollapsed>;

// Surface behind the stories so the translucent fill reads in both themes.
const withLightSurface: Decorator<StepperCollapsedProps> = (Story) => (
	<Box backgroundColor='light' padding='x16'>
		<Story />
	</Box>
);

const useZoom = (initial = 100) => {
	const [value, setValue] = useState(initial);

	return {
		value,
		atMin: value <= 50,
		atMax: value >= 200,
		atInitial: value === initial,
		out: () => setValue((value) => Math.max(50, value - 25)),
		in: () => setValue((value) => Math.min(200, value + 25)),
		reset: () => setValue(initial),
	};
};

const noop = () => undefined;

export const Default: Story = {
	decorators: [withLightSurface],
	render: function Render({ onExpandedChange }) {
		const zoom = useZoom();
		const [expanded, setExpanded] = useState(false);

		const reset = () => {
			zoom.reset();
			setExpanded(false);
		};

		return (
			<StepperCollapsed
				icon='magnifier'
				aria-label='Zoom'
				expanded={expanded}
				onExpandedChange={(next) => {
					onExpandedChange?.(next);
					setExpanded(next);
				}}
				extra={<IconButton variant='secondary' size='large' icon='undo' aria-label='Reset zoom' onPress={reset} />}
			>
				<StepperButton icon='h-bar' aria-label='Zoom out' disabled={zoom.atMin} onPress={zoom.out} />
				<StepperValue>{zoom.value}%</StepperValue>
				<StepperButton icon='plus' aria-label='Zoom in' disabled={zoom.atMax} onPress={zoom.in} />
			</StepperCollapsed>
		);
	},
	parameters: {
		docs: {
			description: {
				story: 'Resetting the zoom puts the value back and folds the stepper, returning the focus to the button.',
			},
		},
	},
};

export const WithoutExtra: Story = {
	decorators: [withLightSurface],
	render: function Render() {
		const zoom = useZoom();
		const [expanded, setExpanded] = useState(false);

		return (
			<StepperCollapsed icon='magnifier' aria-label='Zoom' expanded={expanded} onExpandedChange={setExpanded}>
				<StepperButton icon='h-bar' aria-label='Zoom out' disabled={zoom.atMin} onPress={zoom.out} />
				<StepperValue>{zoom.value}%</StepperValue>
				<StepperButton icon='plus' aria-label='Zoom in' disabled={zoom.atMax} onPress={zoom.in} />
			</StepperCollapsed>
		);
	},
};

export const Expanded: Story = {
	decorators: [withLightSurface],
	render: () => (
		<StepperCollapsed
			icon='magnifier'
			aria-label='Zoom'
			expanded
			onExpandedChange={noop}
			extra={<IconButton variant='secondary' size='large' icon='undo' aria-label='Reset zoom' />}
		>
			<StepperButton icon='h-bar' aria-label='Zoom out' />
			<StepperValue>125%</StepperValue>
			<StepperButton icon='plus' aria-label='Zoom in' />
		</StepperCollapsed>
	),
};

export const Disabled: Story = {
	decorators: [withLightSurface],
	render: () => (
		<StepperCollapsed icon='magnifier' aria-label='Zoom' disabled expanded={false} onExpandedChange={noop}>
			<StepperButton icon='h-bar' aria-label='Zoom out' disabled />
			<StepperValue>100%</StepperValue>
			<StepperButton icon='plus' aria-label='Zoom in' disabled />
		</StepperCollapsed>
	),
	parameters: {
		docs: {
			description: {
				story:
					'When no step is possible, such as a zoom that is locked, the button stays in place but disabled, and the stepper does not expand.',
			},
		},
	},
};

export const Sizes: Story = {
	decorators: [withLightSurface],
	render: () => (
		<Box display='flex' flexDirection='column' alignItems='flex-start' gap='x16'>
			{(['small', 'medium', 'large'] as const).map((size) => (
				<Box key={size} display='flex' alignItems='center' gap='x16'>
					<StepperCollapsed size={size} icon='magnifier' aria-label={`Zoom, ${size}`} expanded={false} onExpandedChange={noop}>
						<StepperButton icon='h-bar' aria-label='Zoom out' />
						<StepperValue>125%</StepperValue>
						<StepperButton icon='plus' aria-label='Zoom in' />
					</StepperCollapsed>
					<StepperCollapsed
						size={size}
						icon='magnifier'
						aria-label={`Zoom, ${size}, expanded`}
						expanded
						onExpandedChange={noop}
						extra={<IconButton variant='secondary' size={size} icon='undo' aria-label='Reset zoom' />}
					>
						<StepperButton icon='h-bar' aria-label='Zoom out' />
						<StepperValue>125%</StepperValue>
						<StepperButton icon='plus' aria-label='Zoom in' />
					</StepperCollapsed>
				</Box>
			))}
		</Box>
	),
	parameters: {
		docs: {
			description: {
				story: 'The button and every segment of the stepper follow `size`; pass the same size to the `extra` control.',
			},
		},
	},
};
