import type { Meta, StoryObj } from '@storybook/react';
import { createRef } from 'react';
import { expect, fn } from 'storybook/test';

import PopoverSurface from './PopoverSurface.js';
import { ariaSnapshot, classContract, expectComputed, expectForwards, isJsdom } from '../../testing/g0.js';

// G0 characterization of PopoverSurface on its develop implementation. A rewrite passes these unedited, in jest and in the
// compiled zero-runtime Storybook; see src/testing/README.md.
export default {
	title: 'Characterization/PopoverSurface',
	component: PopoverSurface,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof PopoverSurface>;

type Story = StoryObj<typeof PopoverSurface>;

const forwardedRef = createRef<HTMLElement>();
const onClick = fn();
const onKeyDown = fn();
const onScroll = fn();

export const Forwarding: Story = {
	render: () => (
		<PopoverSurface
			ref={forwardedRef}
			className='consumer-class'
			id='surface-id'
			title='surface title'
			data-qa='surface-qa'
			data-anything='anything'
			aria-label='surface label'
			role='dialog'
			onClick={onClick}
			onKeyDown={onKeyDown}
			onScroll={onScroll}
		>
			Content
		</PopoverSurface>
	),
	play: async ({ canvasElement }) => {
		const surface = canvasElement.querySelector('[data-qa="surface-qa"]') as HTMLElement;
		await expectForwards(canvasElement, surface, {
			'id': 'surface-id',
			'title': 'surface title',
			'data-qa': 'surface-qa',
			'data-anything': 'anything',
			'aria-label': 'surface label',
			'ref': forwardedRef,
			'handlers': { onClick, onKeyDown, onScroll },
		});
		await expect(surface).toHaveAttribute('role', 'dialog');
		// The consumer's class follows the component's own classes; a generated class may come after it
		const classes = [...surface.classList].filter((name) => !/^rcx-css-/.test(name));
		await expect(classes.at(-1)).toBe('consumer-class');
	},
};

const everyVariation = (
	<div>
		<PopoverSurface>Default</PopoverSurface>
		<PopoverSurface flush>Flush</PopoverSurface>
		<PopoverSurface elevation='1'>Elevation 1</PopoverSurface>
		<PopoverSurface maxHeight='half-screen'>Half screen</PopoverSurface>
		<PopoverSurface maxHeight='most-of-screen'>Most of screen</PopoverSurface>
	</div>
);

export const AriaTree: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		// A plain surface: no role of its own, only the text it holds
		await expect(ariaSnapshot(canvasElement)).toBe(
			['- text: "Default"', '- text: "Flush"', '- text: "Elevation 1"', '- text: "Half screen"', '- text: "Most of screen"'].join('\n'),
		);
	},
};

export const ClassContract: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div > div[0]: rcx-box rcx-box--full rcx-tile rcx-tile--elevation-2 rcx-tile--flush',
				'root > div > div[1]: rcx-box rcx-box--full rcx-tile rcx-tile--elevation-2 rcx-tile--flush',
				'root > div > div[2]: rcx-box rcx-box--full rcx-tile rcx-tile--elevation-1 rcx-tile--flush',
				'root > div > div[3]: rcx-box rcx-box--full rcx-popover-surface--max-height-half-screen rcx-tile rcx-tile--elevation-2 rcx-tile--flush',
				'root > div > div[4]: rcx-box rcx-box--full rcx-popover-surface--max-height-most-of-screen rcx-tile rcx-tile--elevation-2 rcx-tile--flush',
			].join('\n'),
		);
	},
};

export const Layout: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;

		const [plain, flush, , half, most] = [...canvasElement.querySelectorAll<HTMLElement>('.rcx-tile')];

		// A column that scrolls its content, padded on the block axis unless flush
		await expectComputed(plain, 'display', 'flex');
		await expectComputed(plain, 'flex-direction', 'column');
		await expectComputed(plain, 'overflow-y', 'auto');
		await expectComputed(plain, 'padding-top', '12px');
		await expectComputed(plain, 'padding-bottom', '12px');
		await expectComputed(plain, 'padding-left', '0px');
		await expectComputed(plain, 'max-height', 'none');
		await expectComputed(flush, 'padding-top', '0px');
		await expectComputed(flush, 'padding-bottom', '0px');

		// The caps are shares of the viewport
		await expectComputed(half, 'max-height', `${window.innerHeight * 0.5}px`);
		await expectComputed(most, 'max-height', `${window.innerHeight * 0.8}px`);
	},
};
