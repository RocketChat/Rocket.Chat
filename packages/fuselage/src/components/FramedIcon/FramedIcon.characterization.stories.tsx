import nameToCharacterMapping from '@rocket.chat/icons';
import type { Meta, StoryObj } from '@storybook/react';
import { createRef } from 'react';
import { expect, fn } from 'storybook/test';

import FramedIcon from './FramedIcon.js';
import { ariaSnapshot, classContract, computed, expectForwards, isJsdom } from '../../testing/g0.js';
import { Icon } from '../Icon/index.js';

// G0 characterization of FramedIcon on its develop implementation. A rewrite passes these unedited, in jest and in the compiled
// zero-runtime Storybook; see src/testing/README.md.
export default {
	title: 'Characterization/FramedIcon',
	component: FramedIcon,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof FramedIcon>;

type Story = StoryObj<typeof FramedIcon>;

const forwardedRef = createRef<HTMLElement>();
const onClick = fn();
const onMouseEnter = fn();

export const Forwarding: Story = {
	render: () => (
		<FramedIcon
			ref={forwardedRef}
			icon='rocket'
			id='framed-icon-id'
			title='framed icon title'
			data-qa='framed-icon-qa'
			data-anything='anything'
			aria-label='framed icon label'
			onClick={onClick}
			onMouseEnter={onMouseEnter}
		/>
	),
	play: async ({ canvasElement }) => {
		await expectForwards(canvasElement, 'i', {
			'id': 'framed-icon-id',
			'title': 'framed icon title',
			'data-qa': 'framed-icon-qa',
			'data-anything': 'anything',
			'aria-label': 'framed icon label',
			'ref': forwardedRef,
			'handlers': { onClick, onMouseEnter },
		});
	},
};

// On develop the consumer class lands between the Icon classes and the frame ones, so only its presence is characterized
export const ConsumerClassName: Story = {
	render: () => <FramedIcon icon='rocket' className='consumer-class' />,
	play: async ({ canvasElement }) => {
		await expect(canvasElement.querySelector('i')).toHaveClass('consumer-class', 'rcx-framed-icon', 'rcx-icon');
	},
};

export const Glyph: Story = {
	render: () => <FramedIcon icon='rocket' />,
	play: async ({ canvasElement }) => {
		const icon = canvasElement.querySelector('i');
		await expect(icon).toHaveTextContent(nameToCharacterMapping.rocket);
		await expect(icon).toHaveAttribute('aria-hidden', 'true');
	},
};

const everyVariation = (
	<div>
		<FramedIcon icon='rocket' />
		<FramedIcon icon='rocket' neutral />
		<FramedIcon icon='rocket' info />
		<FramedIcon icon='rocket' success />
		<FramedIcon icon='rocket' warning />
		<FramedIcon icon='rocket' danger />
		<FramedIcon icon='rocket' size='x32' />
	</div>
);

export const AriaTree: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		// The glyph is aria-hidden, so a framed icon has no accessible content
		await expect(ariaSnapshot(canvasElement)).toBe('');
	},
};

export const ClassContract: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		const icon = (kind: string) => `rcx-box rcx-box--full rcx-framed-icon rcx-framed-icon--${kind} rcx-icon rcx-icon--name-rocket`;
		await expect(classContract(canvasElement)).toBe(
			[
				`root > div > i[0]: ${icon('neutral')}`,
				`root > div > i[1]: ${icon('neutral')}`,
				`root > div > i[2]: ${icon('info')}`,
				`root > div > i[3]: ${icon('success')}`,
				`root > div > i[4]: ${icon('warning')}`,
				`root > div > i[5]: ${icon('danger')}`,
				`root > div > i[6]: ${icon('neutral')}`,
			].join('\n'),
		);
	},
};

const frame = (root: Element, testId: string) => root.querySelector(`[data-testid="${testId}"]`) as Element;

export const Frame: Story = {
	render: () => (
		<div>
			<FramedIcon icon='rocket' data-testid='default' />
			<FramedIcon icon='rocket' info data-testid='info' />
			<FramedIcon icon='rocket' size='x32' data-testid='x32' />
		</div>
	),
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;
		const framed = frame(canvasElement, 'default');

		await expect(computed(framed, 'padding')).toBe('4px');
		await expect(computed(framed, 'border-radius')).toBe('4px');
		await expect(computed(framed, 'background-color')).not.toBe('rgba(0, 0, 0, 0)');
		// The tint is the same for every kind; only the glyph color changes
		await expect(computed(frame(canvasElement, 'info'), 'background-color')).toBe(computed(framed, 'background-color'));
	},
};

export const Size: Story = {
	render: () => (
		<div>
			<FramedIcon icon='rocket' data-testid='default' />
			<FramedIcon icon='rocket' size='x32' data-testid='x32' />
			<Icon name='rocket' size='x20' data-testid='icon-x20' />
			<Icon name='rocket' size='x32' data-testid='icon-x32' />
		</div>
	),
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;
		// Without a size, the glyph is as large as an Icon of x20
		await expect(computed(frame(canvasElement, 'default'), 'font-size')).toBe(computed(frame(canvasElement, 'icon-x20'), 'font-size'));
		await expect(computed(frame(canvasElement, 'x32'), 'font-size')).toBe(computed(frame(canvasElement, 'icon-x32'), 'font-size'));

		// The glyph keeps the line and weight of an Icon, and the frame adds its padding around it
		for (const [testId, icon, side] of [
			['default', 'icon-x20', 28],
			['x32', 'icon-x32', 40],
		] as const) {
			await expect(computed(frame(canvasElement, testId), 'line-height')).toBe(computed(frame(canvasElement, icon), 'line-height'));
			await expect(computed(frame(canvasElement, testId), 'font-weight')).toBe(computed(frame(canvasElement, icon), 'font-weight'));
			const box = frame(canvasElement, testId).getBoundingClientRect();
			await expect([box.width, box.height]).toEqual([side, side]);
		}
	},
};

export const Tones: Story = {
	render: () => (
		<div>
			<FramedIcon icon='rocket' data-testid='default' />
			<FramedIcon icon='rocket' neutral data-testid='neutral' />
			<FramedIcon icon='rocket' info data-testid='info' />
			<FramedIcon icon='rocket' success data-testid='success' />
			<FramedIcon icon='rocket' warning data-testid='warning' />
			<FramedIcon icon='rocket' danger data-testid='danger' />
			<Icon name='rocket' color='secondary-info' data-testid='font-secondary-info' />
			<Icon name='rocket' color='status-font-on-info' data-testid='font-info' />
			<Icon name='rocket' color='status-font-on-success' data-testid='font-success' />
			<Icon name='rocket' color='status-font-on-warning' data-testid='font-warning' />
			<Icon name='rocket' color='status-font-on-danger' data-testid='font-danger' />
		</div>
	),
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;
		const color = (testId: string) => computed(frame(canvasElement, testId), 'color');

		await expect(color('default')).toBe(color('font-secondary-info'));
		await expect(color('neutral')).toBe(color('font-secondary-info'));
		for (const tone of ['info', 'success', 'warning', 'danger']) {
			await expect(color(tone)).toBe(color(`font-${tone}`));
		}
	},
};
