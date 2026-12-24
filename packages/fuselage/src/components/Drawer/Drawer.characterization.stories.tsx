import type { Meta, StoryObj } from '@storybook/react';
import { createRef, useState } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { expectComputed, expectForwards, isJsdom } from '../../testing/g0';
import { Button } from '../Button';
import Drawer from './Drawer';
import type { DrawerProps } from './DrawerWebProps';

// G0 specs of Drawer: what a consumer can observe of its modal behavior, its forwarding and its closed state. They run in
// jest and in the compiled zero-runtime Storybook; see src/testing/README.md.
export default {
	title: 'Characterization/Drawer',
	component: Drawer,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Drawer>;

type Story = StoryObj<typeof Drawer>;

const onOpenChange = fn();
const forwardedRef = createRef<HTMLDivElement>();

const Harness = ({ type, initiallyOpen = false }: { type: DrawerProps['type']; initiallyOpen?: boolean }) => {
	const [open, setOpen] = useState(initiallyOpen);

	return (
		<div style={{ position: 'relative', display: 'flex', height: 300 }}>
			<Drawer
				type={type}
				role='navigation'
				open={open}
				aria-label='Navigation'
				onOpenChange={(next) => {
					onOpenChange(next);
					setOpen(next);
				}}
			>
				<div style={{ width: 200 }}>
					<Button>First inside</Button>
					<Button>Second inside</Button>
				</div>
			</Drawer>
			<div>
				<Button onClick={() => setOpen(!open)}>Toggle</Button>
				<Button>Outside</Button>
			</div>
		</div>
	);
};

const isHiddenFromAssistiveTechnologies = (element: Element) => element.closest('[aria-hidden="true"]') !== null;

export const OverlayIsModal: Story = {
	render: () => <Harness type='overlay' />,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const toggle = canvas.getByRole('button', { name: 'Toggle' });
		const outside = canvas.getByRole('button', { name: 'Outside' });
		onOpenChange.mockClear();

		await userEvent.click(toggle);

		const dialog = await canvas.findByRole('dialog', { name: 'Navigation' });
		await expect(dialog).toHaveAttribute('aria-modal', 'true');
		await waitFor(() => expect(dialog.ownerDocument.activeElement).toBe(dialog));
		// It holds the focus only to start the trap: it is not a control, so it shows no focus ring
		if (!isJsdom()) {
			await expect(getComputedStyle(dialog).outlineStyle).toBe('none');
		}
		await expect(isHiddenFromAssistiveTechnologies(outside)).toBe(true);
		await expect(isHiddenFromAssistiveTechnologies(dialog)).toBe(false);

		// The focus cycles through the drawer and never reaches the content behind it
		const first = within(dialog).getByRole('button', { name: 'First inside' });
		const second = within(dialog).getByRole('button', { name: 'Second inside' });
		await userEvent.tab();
		await expect(first).toHaveFocus();
		await userEvent.tab();
		await expect(second).toHaveFocus();
		await userEvent.tab();
		await expect(first).toHaveFocus();

		await userEvent.keyboard('{Escape}');

		await expect(onOpenChange).toHaveBeenCalledWith(false);
		await waitFor(() => expect(toggle).toHaveFocus());
		await expect(isHiddenFromAssistiveTechnologies(outside)).toBe(false);
		await expect(dialog).not.toHaveAttribute('aria-modal');
	},
};

export const OverlayClosesOnBackdropPress: Story = {
	render: () => <Harness type='overlay' />,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		onOpenChange.mockClear();

		await userEvent.click(canvas.getByRole('button', { name: 'Toggle' }));
		const backdrop = canvasElement.querySelector<HTMLElement>('.rcx-modal__backdrop');
		if (!backdrop) {
			throw new Error('An open overlay drawer renders a backdrop');
		}

		await userEvent.click(backdrop);

		await expect(onOpenChange).toHaveBeenCalledWith(false);
		await expect(canvasElement.querySelector('.rcx-modal__backdrop')).toBeNull();
	},
};

export const InlineIsNotModal: Story = {
	render: () => <Harness type='inline' initiallyOpen />,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const outside = canvas.getByRole('button', { name: 'Outside' });

		await expect(canvas.queryByRole('dialog')).toBeNull();
		await expect(canvas.getByRole('navigation', { name: 'Navigation' })).toBeInTheDocument();
		await expect(canvasElement.querySelector('.rcx-modal__backdrop')).toBeNull();
		await expect(isHiddenFromAssistiveTechnologies(outside)).toBe(false);

		// The focus moves on from the drawer to the content
		await userEvent.click(canvas.getByRole('button', { name: 'Second inside' }));
		await userEvent.tab();
		await expect(canvas.getByRole('button', { name: 'Toggle' })).toHaveFocus();
	},
};

export const ClosedLeavesTheTabOrder: Story = {
	render: () => <Harness type='inline' initiallyOpen />,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		const drawer = canvasElement.querySelector<HTMLElement>('.rcx-drawer');
		if (!drawer) {
			throw new Error('The drawer renders an element of class rcx-drawer');
		}

		await userEvent.click(canvas.getByRole('button', { name: 'Toggle' }));

		// The stylesheet that hides it is a browser's: jsdom computes no transition and no visibility of a frame
		if (!isJsdom()) {
			// It slides out at the pace it slides in, instead of vanishing
			await expect(getComputedStyle(drawer).transitionDuration).toBe('0.3s');
			await expectComputed(drawer, 'visibility', 'hidden');
			await expect(canvas.queryByRole('button', { name: 'First inside' })).toBeNull();
		}
	},
};

const Scrolling = ({ type }: { type: DrawerProps['type'] }) => (
	<div style={{ position: 'relative', display: 'flex', height: 300 }}>
		<Drawer type={type} role='navigation' open aria-label='Navigation'>
			<div data-testid='scroller' style={{ width: 200, height: '100%', overflowY: 'auto' }}>
				<div style={{ height: 1000 }} />
			</div>
		</Drawer>
	</div>
);

const expectContentScrollsInside = async (canvasElement: HTMLElement) => {
	// jsdom lays nothing out
	if (isJsdom()) {
		return;
	}

	const drawer = canvasElement.querySelector<HTMLElement>('.rcx-drawer');
	const scroller = within(canvasElement).getByTestId('scroller');
	if (!drawer) {
		throw new Error('The drawer renders an element of class rcx-drawer');
	}

	// Content taller than the drawer gets the drawer's height and scrolls, instead of being cut off below it
	await expect(scroller.clientHeight).toBe(drawer.clientHeight);
	await expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight);
};

export const InlineContentScrollsInside: Story = {
	render: () => <Scrolling type='inline' />,
	play: async ({ canvasElement }) => expectContentScrollsInside(canvasElement),
};

export const OverlayContentScrollsInside: Story = {
	render: () => <Scrolling type='overlay' />,
	play: async ({ canvasElement }) => expectContentScrollsInside(canvasElement),
};

export const Forwarding: Story = {
	render: () => (
		<div style={{ position: 'relative', display: 'flex', height: 300 }}>
			<Drawer
				type='inline'
				role='navigation'
				open
				ref={forwardedRef}
				className='consumer-class'
				id='drawer-id'
				data-qa='drawer-qa'
				data-anything='anything'
				aria-label='drawer label'
			>
				<div style={{ width: 200 }} />
			</Drawer>
		</div>
	),
	play: async ({ canvasElement }) => {
		await expectForwards(canvasElement, '.rcx-drawer', {
			'className': 'consumer-class',
			'id': 'drawer-id',
			'data-qa': 'drawer-qa',
			'data-anything': 'anything',
			'aria-label': 'drawer label',
			'ref': forwardedRef,
		});
	},
};
