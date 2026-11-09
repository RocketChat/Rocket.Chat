import type { Meta, StoryObj } from '@storybook/react';
import { createRef } from 'react';
import { expect, fn } from 'storybook/test';

import Grid from './Grid.js';
import GridItem from './GridItem.js';
import { ariaSnapshot, classContract, computed, expectComputed, expectForwards, isJsdom } from '../../testing/g0.js';

// G0 characterization of Grid and GridItem on their develop implementation. A rewrite passes these unedited, in jest and in the
// compiled zero-runtime Storybook; see src/testing/README.md.
export default {
	title: 'Characterization/Grid',
	component: Grid,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Grid>;

type Story = StoryObj<typeof Grid>;

const find = <T extends Element = HTMLElement>(root: Element, selector: string) => {
	const element = root.querySelector<T>(selector);
	if (!element) throw new Error(`No element matches ${selector}`);
	return element;
};

const onGridClick = fn();
const onItemClick = fn();
const gridRef = createRef<HTMLDivElement>();
const itemRef = createRef<HTMLDivElement>();

export const Forwarding: Story = {
	render: () => (
		<Grid
			ref={gridRef}
			className='consumer-grid'
			id='grid-id'
			title='grid title'
			data-qa='grid-qa'
			data-anything='anything'
			aria-label='grid label'
			onClick={onGridClick}
		>
			<GridItem
				ref={itemRef}
				className='consumer-item'
				id='item-id'
				title='item title'
				data-qa='item-qa'
				data-anything='item-anything'
				aria-label='item label'
				onClick={onItemClick}
			>
				cell
			</GridItem>
		</Grid>
	),
	play: async ({ canvasElement }) => {
		await expectForwards(canvasElement, '#grid-id', {
			'className': 'consumer-grid',
			'id': 'grid-id',
			'title': 'grid title',
			'data-qa': 'grid-qa',
			'data-anything': 'anything',
			'aria-label': 'grid label',
			'ref': gridRef,
			'handlers': { onClick: onGridClick },
		});
		await expectForwards(canvasElement, '#item-id', {
			'className': 'consumer-item',
			'id': 'item-id',
			'title': 'item title',
			'data-qa': 'item-qa',
			'data-anything': 'item-anything',
			'aria-label': 'item label',
			'ref': itemRef,
			'handlers': { onClick: onItemClick },
		});
	},
};

const everyVariation = (
	<div>
		<Grid>
			<GridItem>auto</GridItem>
			<GridItem xs={4} sm={8} md={8} lg={12} xl={12}>
				full
			</GridItem>
			<GridItem xs={1} sm={2} md={3} lg={4} xl={5}>
				mixed
			</GridItem>
		</Grid>
		<Grid xs>
			<GridItem xs={2}>xs</GridItem>
		</Grid>
		<Grid sm>
			<GridItem sm={4}>sm</GridItem>
		</Grid>
		<Grid md>
			<GridItem md={4}>md</GridItem>
		</Grid>
		<Grid lg>
			<GridItem lg={6}>lg</GridItem>
		</Grid>
		<Grid xl>
			<GridItem xl={6}>xl</GridItem>
		</Grid>
	</div>
);

export const AriaTree: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(ariaSnapshot(canvasElement)).toBe(
			[
				'- text: "auto"',
				'- text: "full"',
				'- text: "mixed"',
				'- text: "xs"',
				'- text: "sm"',
				'- text: "md"',
				'- text: "lg"',
				'- text: "xl"',
			].join('\n'),
		);
	},
};

export const ClassContract: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div > div[0]: rcx-box rcx-box--full rcx-grid__wrapper',
				'root > div > div[0] > div: rcx-box rcx-box--full rcx-grid',
				'root > div > div[0] > div > div[0]: rcx-box rcx-box--full rcx-grid__item',
				'root > div > div[0] > div > div[1]: rcx-box rcx-box--full rcx-grid__item rcx-grid__item--lg-12 rcx-grid__item--md-8 rcx-grid__item--sm-8 rcx-grid__item--xl-12 rcx-grid__item--xs-4',
				'root > div > div[0] > div > div[2]: rcx-box rcx-box--full rcx-grid__item rcx-grid__item--lg-4 rcx-grid__item--md-3 rcx-grid__item--sm-2 rcx-grid__item--xl-5 rcx-grid__item--xs-1',
				'root > div > div[1]: rcx-box rcx-box--full rcx-grid__wrapper',
				'root > div > div[1] > div: rcx-box rcx-box--full rcx-grid rcx-grid--xs',
				'root > div > div[1] > div > div: rcx-box rcx-box--full rcx-grid__item rcx-grid__item--xs-2',
				'root > div > div[2]: rcx-box rcx-box--full rcx-grid__wrapper',
				'root > div > div[2] > div: rcx-box rcx-box--full rcx-grid rcx-grid--sm',
				'root > div > div[2] > div > div: rcx-box rcx-box--full rcx-grid__item rcx-grid__item--sm-4',
				'root > div > div[3]: rcx-box rcx-box--full rcx-grid__wrapper',
				'root > div > div[3] > div: rcx-box rcx-box--full rcx-grid rcx-grid--md',
				'root > div > div[3] > div > div: rcx-box rcx-box--full rcx-grid__item rcx-grid__item--md-4',
				'root > div > div[4]: rcx-box rcx-box--full rcx-grid__wrapper',
				'root > div > div[4] > div: rcx-box rcx-box--full rcx-grid rcx-grid--lg',
				'root > div > div[4] > div > div: rcx-box rcx-box--full rcx-grid__item rcx-grid__item--lg-6',
				'root > div > div[5]: rcx-box rcx-box--full rcx-grid__wrapper',
				'root > div > div[5] > div: rcx-box rcx-box--full rcx-grid rcx-grid--xl',
				'root > div > div[5] > div > div: rcx-box rcx-box--full rcx-grid__item rcx-grid__item--xl-6',
			].join('\n'),
		);
	},
};

// A breakpoint flag on the grid applies that breakpoint's columns and gutters to its items whatever the viewport
export const ForcedBreakpoint: Story = {
	render: () => (
		<div style={{ width: 600 }}>
			<Grid xs data-qa='xs'>
				<GridItem xs={1} data-qa='xs-1'>
					a
				</GridItem>
				<GridItem xs={4} data-qa='xs-4'>
					b
				</GridItem>
			</Grid>
			<Grid md data-qa='md'>
				<GridItem md={4} data-qa='md-4'>
					a
				</GridItem>
				<GridItem md={2} data-qa='md-2'>
					b
				</GridItem>
				<GridItem data-qa='md-auto'>c</GridItem>
			</Grid>
			<Grid xl data-qa='xl'>
				<GridItem xl={3} data-qa='xl-3'>
					a
				</GridItem>
			</Grid>
		</div>
	),
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;
		const part = (qa: string) => find(canvasElement, `[data-qa="${qa}"]`);

		await expectComputed(part('xs'), 'display', 'flex');
		await expectComputed(part('xs'), 'flex-wrap', 'wrap');
		await expectComputed(find(canvasElement, '.rcx-grid__wrapper'), 'overflow', 'hidden');
		await expectComputed(part('xs-1'), 'flex-basis', '25%');
		await expectComputed(part('xs-1'), 'max-width', '25%');
		await expectComputed(part('xs-4'), 'flex-basis', '100%');
		await expectComputed(part('xs-4'), 'flex-grow', '0');

		await expectComputed(part('md-4'), 'flex-basis', '50%');
		await expectComputed(part('md-2'), 'flex-basis', '25%');
		await expectComputed(part('md-auto'), 'flex-grow', '1');
		await expectComputed(part('md-auto'), 'flex-basis', '0px');

		await expectComputed(part('xl-3'), 'flex-basis', '25%');
	},
};

// The gutter follows the viewport's breakpoint; whatever it is, the grid's negative margin cancels its items' padding
export const Gutters: Story = {
	render: () => (
		<Grid data-qa='grid'>
			<GridItem data-qa='item'>a</GridItem>
		</Grid>
	),
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;
		const grid = find(canvasElement, '[data-qa="grid"]');
		const item = find(canvasElement, '[data-qa="item"]');
		await expectComputed(item, 'padding-top', /^(8|12)px$/);
		const gutter = computed(item, 'padding-top');
		await expectComputed(item, 'padding-left', gutter);
		await expectComputed(grid, 'margin-top', `-${gutter}`);
		await expectComputed(grid, 'margin-left', `-${gutter}`);
	},
};
