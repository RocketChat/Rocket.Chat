import type { Meta, StoryObj } from '@storybook/react';
import { createRef } from 'react';
import { expect, fn } from 'storybook/test';

import Stack, { type StackProps } from './Stack.js';
import { ariaSnapshot, classContract, expectComputed, expectForwards, isJsdom } from '../../testing/g0.js';

// G0 characterization of Stack on its develop implementation. A rewrite passes these unedited, in jest and in the compiled
// zero-runtime Storybook; see src/testing/README.md.
export default {
	title: 'Characterization/Stack',
	component: Stack,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof Stack>;

type Story = StoryObj<typeof Stack>;

const find = <T extends Element = HTMLElement>(root: Element, selector: string) => {
	const element = root.querySelector<T>(selector);
	if (!element) throw new Error(`No element matches ${selector}`);
	return element;
};

const onClick = fn();
const onSubmit = fn((event: { preventDefault: () => void }) => event.preventDefault());
const forwardedRef = createRef<HTMLElement>();

export const Forwarding: Story = {
	render: () => (
		<Stack
			ref={forwardedRef}
			className='consumer-class'
			id='stack-id'
			title='stack title'
			data-qa='stack-qa'
			data-anything='anything'
			aria-label='stack label'
			onClick={onClick}
		>
			<span>one</span>
		</Stack>
	),
	play: async ({ canvasElement }) => {
		// The class reaches the element, but develop's Box writes its generated class after it, so its order is not asserted
		await expect(canvasElement.querySelector('#stack-id')).toHaveClass('consumer-class');
		await expectForwards(canvasElement, '#stack-id', {
			'id': 'stack-id',
			'title': 'stack title',
			'data-qa': 'stack-qa',
			'data-anything': 'anything',
			'aria-label': 'stack label',
			'ref': forwardedRef,
			'handlers': { onClick },
		});
	},
};

export const FormAndFieldset: Story = {
	render: () => (
		<Stack is='form' action='/save' method='post' noValidate autoComplete='off' onSubmit={onSubmit} aria-label='form'>
			<Stack is='fieldset' disabled name='group'>
				<button type='submit'>Save</button>
			</Stack>
			<button type='submit'>Send</button>
		</Stack>
	),
	play: async ({ canvasElement }) => {
		const form = find(canvasElement, 'form');
		await expect(form).toHaveAttribute('action', '/save');
		await expect(form).toHaveAttribute('method', 'post');
		await expect(form).toHaveAttribute('novalidate');
		await expect(form).toHaveAttribute('autocomplete', 'off');
		const fieldset = find(canvasElement, 'fieldset');
		await expect(fieldset).toBeDisabled();
		await expect(fieldset).toHaveAttribute('name', 'group');
		await expect(canvasElement.querySelector('fieldset button')).toBeDisabled();
		find<HTMLButtonElement>(canvasElement, 'form > button').click();
		await expect(onSubmit).toHaveBeenCalledTimes(1);
	},
};

const everyVariation = (
	<div>
		<Stack>column</Stack>
		<Stack direction='row'>row</Stack>
		<Stack is='section' aria-label='section'>
			section
		</Stack>
		<Stack is='ul' aria-label='list'>
			<Stack is='li'>item</Stack>
		</Stack>
		<Stack is='form' aria-label='form'>
			form
		</Stack>
		<Stack is='fieldset'>
			<legend>fieldset</legend>
		</Stack>
		<Stack is='span'>span</Stack>
		<Stack gap='x8' align='center' justify='space-between' wrap grow>
			all
		</Stack>
	</div>
);

export const AriaTree: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(ariaSnapshot(canvasElement)).toBe(
			[
				'- text: "column"',
				'- text: "row"',
				'- text: "section"',
				'- list "list":',
				'  - listitem:',
				'    - text: "item"',
				'- form "form":',
				'  - text: "form"',
				'- text: "fieldset"',
				'- text: "span"',
				'- text: "all"',
			].join('\n'),
		);
		// The snapshot leaves a section out, so the named region is checked on its own
		await expect(canvasElement.querySelector('section')).toHaveAccessibleName('section');
	},
};

export const ClassContract: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div > div[0]: rcx-box rcx-box--full',
				'root > div > div[1]: rcx-box rcx-box--full',
				'root > div > section: rcx-box rcx-box--full',
				'root > div > ul: rcx-box rcx-box--full rcx-stack--list',
				'root > div > ul > li: rcx-box rcx-box--full',
				'root > div > form: rcx-box rcx-box--full',
				'root > div > fieldset: rcx-box rcx-box--full rcx-stack--fieldset',
				'root > div > span: rcx-box rcx-box--full',
				'root > div > div[2]: rcx-box rcx-box--full',
			].join('\n'),
		);
	},
};

// The numeric form of a spacing token, which `gap` accepts as well as its name
const numericGap: StackProps['gap'] = 16;

export const Layout: Story = {
	render: () => (
		<div style={{ display: 'flex' }}>
			<Stack data-qa='default'>
				<span>a</span>
			</Stack>
			<Stack data-qa='row' direction='row' gap='x8' align='start' justify='end' wrap grow>
				<span>a</span>
			</Stack>
			<Stack data-qa='numeric' gap={numericGap} align='baseline' justify='space-between'>
				<span>a</span>
			</Stack>
			<Stack data-qa='centered' align='center' justify='center'>
				<span>a</span>
			</Stack>
			<Stack data-qa='edges' align='end' justify='start'>
				<span>a</span>
			</Stack>
			<Stack data-qa='stretch' align='stretch'>
				<span>a</span>
			</Stack>
			<Stack is='ul' data-qa='list'>
				<li>a</li>
			</Stack>
			<Stack is='fieldset' data-qa='fieldset'>
				<span>a</span>
			</Stack>
			<Stack is='span' data-qa='span'>
				<span>a</span>
			</Stack>
		</div>
	),
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;
		const part = (qa: string) => find(canvasElement, `[data-qa="${qa}"]`);

		await expectComputed(part('default'), 'display', 'flex');
		await expectComputed(part('default'), 'flex-direction', 'column');
		await expectComputed(part('default'), 'flex-wrap', 'nowrap');
		await expectComputed(part('default'), 'flex-grow', '0');

		await expectComputed(part('row'), 'flex-direction', 'row');
		await expectComputed(part('row'), 'gap', '8px');
		await expectComputed(part('row'), 'align-items', 'flex-start');
		await expectComputed(part('row'), 'justify-content', 'flex-end');
		await expectComputed(part('row'), 'flex-wrap', 'wrap');
		await expectComputed(part('row'), 'flex-grow', '1');

		await expectComputed(part('numeric'), 'gap', '16px');
		await expectComputed(part('numeric'), 'align-items', 'baseline');
		await expectComputed(part('numeric'), 'justify-content', 'space-between');

		await expectComputed(part('centered'), 'align-items', 'center');
		await expectComputed(part('centered'), 'justify-content', 'center');
		await expectComputed(part('edges'), 'align-items', 'flex-end');
		await expectComputed(part('edges'), 'justify-content', 'flex-start');
		await expectComputed(part('stretch'), 'align-items', 'stretch');

		await expectComputed(part('list'), 'list-style-type', 'none');
		await expectComputed(part('list'), 'padding-inline-start', '0px');
		await expectComputed(part('list'), 'margin-block-start', '0px');
		await expectComputed(part('fieldset'), 'border-top-width', '0px');
		await expectComputed(part('fieldset'), 'padding-top', '0px');
		await expectComputed(part('fieldset'), 'margin-inline-start', '0px');
		await expectComputed(part('span'), 'display', 'flex');
	},
};
