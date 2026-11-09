import type { Meta, StoryObj } from '@storybook/react';
import { expect, fireEvent, fn, waitFor } from 'storybook/test';

import { classContract, expectComputed, isJsdom } from '../../testing/g0.js';
import { Box } from '../Box/index.js';
import Scrollable from './Scrollable.js';

// G0 characterization of Scrollable on its develop implementation. A rewrite passes these unedited, in jest and in the compiled
// zero-runtime Storybook; see src/testing/README.md.
export default {
	title: 'Characterization/Scrollable',
	component: Scrollable,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof Scrollable>;

type Story = StoryObj<typeof Scrollable>;

const generated = (element: Element) => [...element.classList].filter((name) => /^rcx-css-/.test(name));

const tall = <div style={{ width: 400, height: 400 }}>Content</div>;

const everyVariation = (
	<div>
		<Scrollable>
			<Box className='consumer-class' data-qa='both' tabIndex={0} width={100} height={100}>
				{tall}
			</Box>
		</Scrollable>
		<Scrollable horizontal>
			<Box data-qa='horizontal' tabIndex={0} width={100} height={100}>
				{tall}
			</Box>
		</Scrollable>
		<Scrollable vertical>
			<Box data-qa='vertical' tabIndex={0} width={100} height={100}>
				{tall}
			</Box>
		</Scrollable>
		<Scrollable smooth>
			<Box data-qa='smooth' tabIndex={0} width={100} height={100}>
				{tall}
			</Box>
		</Scrollable>
	</div>
);

const part = (root: HTMLElement, name: string) => root.querySelector<HTMLElement>(`[data-qa="${name}"]`) as HTMLElement;

export const PatchedChild: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		// The child keeps its own classes and the consumer's, and takes the component's class after them
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div > div[0]: rcx-box rcx-box--full rcx-scrollable rcx-scrollable--both',
				'root > div > div[1]: rcx-box rcx-box--full rcx-scrollable rcx-scrollable--horizontal',
				'root > div > div[2]: rcx-box rcx-box--full rcx-scrollable rcx-scrollable--vertical',
				'root > div > div[3]: rcx-box rcx-box--full rcx-scrollable rcx-scrollable--both rcx-scrollable--smooth',
			].join('\n'),
		);
		const both = part(canvasElement, 'both');
		await expect(both).toHaveClass('consumer-class');
		for (const name of ['both', 'horizontal', 'vertical', 'smooth']) {
			await expect(generated(part(canvasElement, name)).length).toBeGreaterThanOrEqual(1);
		}
	},
};

export const Overflow: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;

		// Both axes scroll, unless one is named; the child is the containing block of what it positions
		const both = part(canvasElement, 'both');
		await expectComputed(both, 'overflow-x', 'auto');
		await expectComputed(both, 'overflow-y', 'auto');
		await expectComputed(both, 'position', 'relative');
		await expectComputed(both, 'scroll-behavior', 'auto');

		// Only the named axis is set; a browser computes the other one, left visible, as auto
		await expectComputed(part(canvasElement, 'horizontal'), 'overflow-x', 'auto');
		await expectComputed(part(canvasElement, 'horizontal'), 'overflow-y', 'auto');
		await expectComputed(part(canvasElement, 'vertical'), 'overflow-y', 'auto');
		await expectComputed(part(canvasElement, 'vertical'), 'overflow-x', 'auto');
		await expectComputed(part(canvasElement, 'smooth'), 'scroll-behavior', 'smooth');
	},
};

export const KeepsTheChildOverflow: Story = {
	render: () => (
		<Scrollable vertical>
			<Box data-qa='hidden' overflow='hidden' width={100} height={100}>
				{tall}
			</Box>
		</Scrollable>
	),
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;

		// An overflow the child sets itself wins over the scrolling axis
		await expectComputed(part(canvasElement, 'hidden'), 'overflow-y', 'hidden');
	},
};

const onScrollContent = fn();

export const ScrollContent: Story = {
	render: () => (
		<Scrollable vertical onScrollContent={onScrollContent}>
			<Box data-qa='scrolled' tabIndex={0} width={100} height={100}>
				{tall}
			</Box>
		</Scrollable>
	),
	play: async ({ canvasElement }) => {
		const scrolled = part(canvasElement, 'scrolled');
		const before = onScrollContent.mock.calls.length;

		// The first scroll reports which edges the content touches
		await fireEvent.scroll(scrolled);
		await waitFor(() => expect(onScrollContent.mock.calls.length).toBe(before + 1));
		await expect(onScrollContent).toHaveBeenLastCalledWith({
			top: true,
			bottom: expect.any(Boolean),
			left: true,
			right: expect.any(Boolean),
		});
	},
};

const onScroll = fn();
const ignoredScrollContent = fn();

export const ConsumerOnScrollWins: Story = {
	render: () => (
		<Scrollable vertical onScrollContent={ignoredScrollContent}>
			<Box data-qa='own-handler' tabIndex={0} width={100} height={100} onScroll={onScroll}>
				{tall}
			</Box>
		</Scrollable>
	),
	play: async ({ canvasElement }) => {
		const before = onScroll.mock.calls.length;

		// A child that listens to scroll itself keeps its handler, and onScrollContent is never called
		await fireEvent.scroll(part(canvasElement, 'own-handler'));
		await expect(onScroll.mock.calls.length).toBe(before + 1);
		await expect(ignoredScrollContent).not.toHaveBeenCalled();
	},
};

export const NoHandlerWithoutScrollContent: Story = {
	render: () => (
		<Scrollable vertical>
			<Box data-qa='quiet' tabIndex={0} width={100} height={100}>
				{tall}
			</Box>
		</Scrollable>
	),
	play: async ({ canvasElement }) => {
		// Without onScrollContent nothing listens, so a scroll is harmless
		await fireEvent.scroll(part(canvasElement, 'quiet'));
		await expect(part(canvasElement, 'quiet')).toBeInTheDocument();
	},
};
