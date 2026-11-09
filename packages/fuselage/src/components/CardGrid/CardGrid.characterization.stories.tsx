import type { Meta, StoryObj } from '@storybook/react';
import { createRef } from 'react';
import { expect, fn } from 'storybook/test';

import CardGrid from './CardGrid.js';
import CardGridItem from './CardGridItem.js';
import { ariaSnapshot, classContract, expectComputed, expectForwards, isJsdom } from '../../testing/g0.js';

// G0 characterization of CardGrid and CardGridItem on their develop implementation. A rewrite passes these unedited, in jest
// and in the compiled zero-runtime Storybook; see src/testing/README.md.
export default {
	title: 'Characterization/CardGrid',
	component: CardGrid,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof CardGrid>;

type Story = StoryObj<typeof CardGrid>;

const find = <T extends Element = HTMLElement>(root: Element, selector: string) => {
	const element = root.querySelector<T>(selector);
	if (!element) throw new Error(`No element matches ${selector}`);
	return element;
};

const onClick = fn();
const forwardedRef = createRef<HTMLDivElement>();

export const Forwarding: Story = {
	render: () => (
		<CardGrid
			ref={forwardedRef}
			className='consumer-class'
			id='card-grid-id'
			title='card grid title'
			data-qa='card-grid-qa'
			data-anything='anything'
			aria-label='card grid label'
			onClick={onClick}
		>
			<div>card</div>
		</CardGrid>
	),
	play: async ({ canvasElement }) => {
		await expectForwards(canvasElement, '#card-grid-id', {
			'className': 'consumer-class',
			'id': 'card-grid-id',
			'title': 'card grid title',
			'data-qa': 'card-grid-qa',
			'data-anything': 'anything',
			'aria-label': 'card grid label',
			'ref': forwardedRef,
			'handlers': { onClick },
		});
	},
};

const everyVariation = (
	<div>
		<CardGrid>
			<div>plain</div>
			{null}
			<div>second</div>
		</CardGrid>
		<CardGrid breakpoints={{ xs: 4, sm: 4, md: 4, lg: 6, xl: 4 }} minRowHeight={120}>
			<div>with breakpoints</div>
			<CardGridItem xs={4} sm={8} md={8} lg={12} xl={8}>
				<div>own spans</div>
			</CardGridItem>
		</CardGrid>
	</div>
);

export const AriaTree: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(ariaSnapshot(canvasElement)).toBe(
			['- text: "plain"', '- text: "second"', '- text: "with breakpoints"', '- text: "own spans"'].join('\n'),
		);
	},
};

export const ClassContract: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div > div[0]: rcx-box rcx-box--full rcx-grid__wrapper',
				'root > div > div[0] > div: rcx-box rcx-box--full rcx-card-grid rcx-grid',
				'root > div > div[0] > div > div[0]: rcx-box rcx-box--full rcx-card-grid__item rcx-grid__item',
				'root > div > div[0] > div > div[1]: rcx-box rcx-box--full rcx-card-grid__item rcx-grid__item',
				'root > div > div[1]: rcx-box rcx-box--full rcx-grid__wrapper',
				'root > div > div[1] > div: rcx-box rcx-box--full rcx-card-grid rcx-grid',
				'root > div > div[1] > div > div[0]: rcx-box rcx-box--full rcx-card-grid__item rcx-grid__item rcx-grid__item--lg-6 rcx-grid__item--md-4 rcx-grid__item--sm-4 rcx-grid__item--xl-4 rcx-grid__item--xs-4',
				'root > div > div[1] > div > div[1]: rcx-box rcx-box--full rcx-card-grid__item rcx-grid__item rcx-grid__item--lg-12 rcx-grid__item--md-8 rcx-grid__item--sm-8 rcx-grid__item--xl-8 rcx-grid__item--xs-4',
			].join('\n'),
		);
	},
};

export const NullChildren: Story = {
	render: () => (
		<CardGrid data-qa='grid'>
			{null}
			<div>one</div>
			{null}
		</CardGrid>
	),
	play: async ({ canvasElement }) => {
		const grid = find(canvasElement, '[data-qa="grid"]');
		await expect(grid.children).toHaveLength(1);
	},
};

export const MinRowHeight: Story = {
	render: () => (
		<div>
			<CardGrid minRowHeight={120} data-qa='tall'>
				<div>a</div>
				<CardGridItem>
					<div>b</div>
				</CardGridItem>
			</CardGrid>
			<CardGrid data-qa='auto'>
				<div>c</div>
			</CardGrid>
		</div>
	),
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;
		const [wrapped, own] = [...canvasElement.querySelectorAll('[data-qa="tall"] > *')];
		const [plain] = [...canvasElement.querySelectorAll('[data-qa="auto"] > *')];
		await expectComputed(wrapped, 'min-height', '120px');
		await expectComputed(own, 'min-height', '120px');
		await expectComputed(plain, 'min-height', 'auto');
		await expectComputed(wrapped, 'display', 'grid');
		await expectComputed(wrapped, 'padding-top', '8px');
		await expectComputed(find(canvasElement, '[data-qa="tall"]'), 'margin-top', '-8px');
	},
};

export const Breakpoints: Story = {
	render: () => (
		<div style={{ width: 600 }}>
			<CardGrid breakpoints={{ xs: 2, sm: 2, md: 2, lg: 3, xl: 2 }} data-qa='grid'>
				<div>a</div>
				<CardGridItem xs={4} sm={8} md={8} lg={12} xl={12}>
					<div>b</div>
				</CardGridItem>
			</CardGrid>
		</div>
	),
	play: async ({ canvasElement }) => {
		const [wrapped, own] = [...canvasElement.querySelectorAll('[data-qa="grid"] > *')];
		await expect(wrapped).toHaveClass('rcx-card-grid__item');
		await expect(own).toHaveClass('rcx-card-grid__item');
		if (isJsdom()) return;
		await expectComputed(own, 'max-width', '100%');
		await expectComputed(own, 'flex-grow', '0');
	},
};
