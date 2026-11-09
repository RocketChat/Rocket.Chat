import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { expect, fireEvent, fn, userEvent, waitFor, within } from 'storybook/test';

import type { VisibilityType } from './AnimatedVisibility.js';
import AnimatedVisibility from './AnimatedVisibility.js';
import { ariaSnapshot, classContract, expectComputed, isJsdom } from '../../testing/g0.js';
import { Box } from '../Box/index.js';

// G0 characterization of AnimatedVisibility on its develop implementation. A rewrite passes these unedited, in jest and in the
// compiled zero-runtime Storybook; see src/testing/README.md.
export default {
	title: 'Characterization/AnimatedVisibility',
	component: AnimatedVisibility,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof AnimatedVisibility>;

type Story = StoryObj<typeof AnimatedVisibility>;

// The classes the component adds to the child: neither the consumer's nor a Box's own
const ownClasses = (element: Element) => [...element.classList].filter((name) => !/^consumer-|^rcx-box/.test(name));

export const EveryVisibility: Story = {
	render: () => (
		<div>
			<AnimatedVisibility visibility='visible'>
				<div className='consumer-visible'>Visible</div>
			</AnimatedVisibility>
			<AnimatedVisibility visibility='hidden'>
				<div className='consumer-hidden'>Hidden</div>
			</AnimatedVisibility>
			<AnimatedVisibility>
				<div className='consumer-default'>Default</div>
			</AnimatedVisibility>
			{/* Paused, so a browser does not end the animation and leave these states before the checks */}
			<AnimatedVisibility visibility='unhiding'>
				<div className='consumer-unhiding' style={{ animationPlayState: 'paused' }}>
					Unhiding
				</div>
			</AnimatedVisibility>
			<AnimatedVisibility visibility='hiding'>
				<div className='consumer-hiding' style={{ animationPlayState: 'paused' }}>
					Hiding
				</div>
			</AnimatedVisibility>
		</div>
	),
	play: async ({ canvasElement }) => {
		// Hidden, or no visibility at all, renders nothing; any other state renders the child as it is
		await expect(ariaSnapshot(canvasElement)).toBe(['- text: "Visible"', '- text: "Unhiding"', '- text: "Hiding"'].join('\n'));
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div > div[0]: rcx-animated-visibility--visible',
				'root > div > div[1]: rcx-animated-visibility--unhiding',
				'root > div > div[2]: rcx-animated-visibility--hiding',
			].join('\n'),
		);
		await expect(canvasElement.querySelectorAll(':scope > div > div')).toHaveLength(3);

		// The consumer's class stays first, and one class of the component's own follows it
		for (const name of ['consumer-visible', 'consumer-unhiding', 'consumer-hiding']) {
			const child = canvasElement.querySelector(`.${name}`) as HTMLElement;
			await expect(child.classList[0]).toBe(name);
			await expect(ownClasses(child)).toHaveLength(1);
		}
	},
};

export const BoxChild: Story = {
	render: () => (
		<AnimatedVisibility visibility='visible'>
			<Box className='consumer-class' data-qa='box-child'>
				Box child
			</Box>
		</AnimatedVisibility>
	),
	play: async ({ canvasElement }) => {
		// A Box child keeps its own classes and the consumer's, and takes the component's class as well
		const child = canvasElement.querySelector('[data-qa="box-child"]') as HTMLElement;
		await expect(classContract(canvasElement)).toBe('root > div: rcx-animated-visibility--visible rcx-box rcx-box--full');
		await expect(child).toHaveClass('consumer-class');
		await expect(ownClasses(child).length).toBeGreaterThanOrEqual(1);
	},
};

const onAnimationEnd = fn();

const Toggle = ({ initial }: { initial: VisibilityType }) => {
	const [visibility, setVisibility] = useState<VisibilityType>(initial);

	return (
		<div>
			<button onClick={() => setVisibility('visible')}>Show</button>
			<button onClick={() => setVisibility('hidden')}>Hide</button>
			<AnimatedVisibility visibility={visibility}>
				<div data-qa='child' className='consumer-class' onAnimationEnd={onAnimationEnd}>
					Child
				</div>
			</AnimatedVisibility>
		</div>
	);
};

// jsdom runs no animation, so it is told that one ended; a browser ends it by itself
const endAnimation = async (child: Element) => {
	if (isJsdom()) await fireEvent.animationEnd(child);
};

export const ShowAndHide: Story = {
	render: () => <Toggle initial='hidden' />,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const child = () => canvasElement.querySelector<HTMLElement>('[data-qa="child"]');

		await expect(child()).toBeNull();

		// Showing mounts the child while it animates in; a browser may end the animation before the next check
		const calls = onAnimationEnd.mock.calls.length;
		await userEvent.click(canvas.getByRole('button', { name: 'Show' }));
		await waitFor(() => expect(child()).not.toBeNull());
		if (!isJsdom()) {
			await expectComputed(child() as HTMLElement, 'animation-duration', '0.23s');
			await expectComputed(child() as HTMLElement, 'animation-fill-mode', 'both');
		}
		await endAnimation(child() as HTMLElement);
		// The consumer's own handler still hears the animation end
		await waitFor(() => expect(onAnimationEnd.mock.calls.length).toBeGreaterThan(calls));
		await expect(child()).toHaveTextContent('Child');
		if (!isJsdom()) await expectComputed(child() as HTMLElement, 'opacity', '1');

		// Hiding animates out, then unmounts the child
		await userEvent.click(canvas.getByRole('button', { name: 'Hide' }));
		await expect(child()).not.toBeNull();
		await endAnimation(child() as HTMLElement);
		await waitFor(() => expect(child()).toBeNull());
	},
};

export const InitiallyVisible: Story = {
	render: () => <Toggle initial='visible' />,
	play: async ({ canvasElement }) => {
		const child = canvasElement.querySelector<HTMLElement>('[data-qa="child"]') as HTMLElement;

		// Visible from the start: shown at once, without an animation to wait for
		await expect(child).toHaveTextContent('Child');
		if (!isJsdom()) {
			await expectComputed(child, 'animation-name', 'none');
			await expectComputed(child, 'opacity', '1');
		}
	},
};
