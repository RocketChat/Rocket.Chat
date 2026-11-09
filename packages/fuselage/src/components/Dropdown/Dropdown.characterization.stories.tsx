import type { Meta, StoryObj } from '@storybook/react';
import { createRef, useRef } from 'react';
import { expect, fn, waitFor } from 'storybook/test';

import Dropdown from './Dropdown.js';
import { ariaSnapshot, classContract, expectComputed, expectForwards, isJsdom } from '../../testing/g0.js';

// G0 characterization of Dropdown on its develop implementation. A rewrite passes these unedited, in jest and in the compiled
// zero-runtime Storybook; see src/testing/README.md.
export default {
	title: 'Characterization/Dropdown',
	component: Dropdown,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof Dropdown>;

type Story = StoryObj<typeof Dropdown>;

// Dropdown picks the popover or the bottom sheet from `(min-width: 500px)`: each story fixes the answer before it renders
const viewport = (wide: boolean) => () => {
	const original = window.matchMedia;
	window.matchMedia = (media: string) =>
		({
			media,
			matches: wide,
			onchange: null,
			addEventListener: () => undefined,
			removeEventListener: () => undefined,
			addListener: () => undefined,
			removeListener: () => undefined,
			dispatchEvent: () => false,
		}) as MediaQueryList;
	return () => {
		window.matchMedia = original;
	};
};

const desktop = viewport(true);
const mobile = viewport(false);

// The popover places itself through the ref it is given, so the story always passes one
const Anchored = ({ ref, ...props }: Omit<Parameters<typeof Dropdown>[0], 'reference'>) => {
	const reference = useRef<HTMLButtonElement>(null);
	const ownRef = useRef<HTMLElement>(null);

	return (
		<>
			<button ref={reference}>Anchor</button>
			<Dropdown reference={reference} ref={ref ?? ownRef} {...props} />
		</>
	);
};

const desktopRef = createRef<HTMLElement>();
const mobileRef = createRef<HTMLElement>();
const onClick = fn();
const onKeyDown = fn();

const forwardedProps = {
	'className': 'consumer-class',
	'id': 'dropdown-id',
	'title': 'dropdown title',
	'data-qa': 'dropdown-qa',
	'data-anything': 'anything',
	'aria-label': 'dropdown label',
	onClick,
	onKeyDown,
};

const expectForwarded = async (canvasElement: HTMLElement, ref: typeof desktopRef) => {
	const { onClick: click, onKeyDown: keyDown, className, ...attributes } = forwardedProps;
	const surface = canvasElement.querySelector('[data-qa="dropdown-qa"]') as HTMLElement;
	await expectForwards(canvasElement, surface, { ...attributes, ref, handlers: { onClick: click, onKeyDown: keyDown } });
	// The consumer's class reaches the surface, after the classes of the surface itself
	const classes = [...surface.classList];
	await expect(classes.indexOf(className)).toBeGreaterThan(classes.indexOf('rcx-tile'));
	// A test id of its own, which the consumer's replaces
	await expect(surface).toHaveAttribute('data-testid', 'dropdown');
};

export const DesktopForwarding: Story = {
	beforeEach: desktop,
	render: () => (
		<Anchored ref={desktopRef} {...forwardedProps}>
			Content
		</Anchored>
	),
	play: async ({ canvasElement }) => {
		await expectForwarded(canvasElement, desktopRef);
	},
};

export const MobileForwarding: Story = {
	beforeEach: mobile,
	render: () => (
		<Anchored ref={mobileRef} {...forwardedProps}>
			Content
		</Anchored>
	),
	play: async ({ canvasElement }) => {
		await expectForwarded(canvasElement, mobileRef);
	},
};

export const TestIdReplaced: Story = {
	beforeEach: mobile,
	render: () => <Anchored data-testid='mine'>Content</Anchored>,
	play: async ({ canvasElement }) => {
		await expect(canvasElement.querySelector('[data-testid="mine"]')).not.toBeNull();
		await expect(canvasElement.querySelector('[data-testid="dropdown"]')).toBeNull();
	},
};

export const DesktopAriaTree: Story = {
	beforeEach: desktop,
	render: () => <Anchored>Content</Anchored>,
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(ariaSnapshot(canvasElement)).toBe(['- button "Anchor"', '- text: "Content"'].join('\n')));
	},
};

export const MobileAriaTree: Story = {
	beforeEach: mobile,
	render: () => <Anchored>Content</Anchored>,
	play: async ({ canvasElement }) => {
		await expect(ariaSnapshot(canvasElement)).toBe(['- button "Anchor"', '- text: "Content"'].join('\n'));
	},
};

export const DesktopClassContract: Story = {
	beforeEach: desktop,
	render: () => <Anchored>Content</Anchored>,
	play: async ({ canvasElement }) => {
		await waitFor(() => expect(canvasElement).toHaveTextContent('Content'));
		await expect(classContract(canvasElement)).toBe(
			['root > div: rcx-box rcx-box--full rcx-tile rcx-tile--elevation-2 rcx-tile--flush', 'root > div > div: rcx-box rcx-box--full'].join(
				'\n',
			),
		);
	},
};

export const MobileClassContract: Story = {
	beforeEach: mobile,
	render: () => <Anchored>Content</Anchored>,
	play: async ({ canvasElement }) => {
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div: rcx-box rcx-box--full rcx-dropdown__bottom-sheet rcx-popover-surface--max-height-most-of-screen rcx-tile rcx-tile--elevation-2 rcx-tile--flush',
				'root > div > div: rcx-box rcx-box--full rcx-dropdown__bottom-sheet-content',
			].join('\n'),
		);
	},
};

export const DesktopPlacement: Story = {
	beforeEach: desktop,
	render: () => <Anchored>Content</Anchored>,
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;

		const surface = canvasElement.querySelector<HTMLElement>('[data-testid="dropdown"]') as HTMLElement;
		const anchor = canvasElement.querySelector('button') as HTMLElement;

		// Placed below the anchor, aligned to its start, once the position is known
		await waitFor(() => expect(surface).toHaveTextContent('Content'));
		await waitFor(() =>
			expect(Math.round(surface.getBoundingClientRect().top)).toBeGreaterThanOrEqual(Math.round(anchor.getBoundingClientRect().bottom)),
		);
		await expect(Math.round(surface.getBoundingClientRect().left)).toBe(Math.round(anchor.getBoundingClientRect().left));
		await expectComputed(surface, 'padding-top', '12px');
		await expectComputed(surface, 'overflow-y', 'auto');
	},
};

export const MobileSheet: Story = {
	beforeEach: mobile,
	render: () => <Anchored>Content</Anchored>,
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;

		const surface = canvasElement.querySelector<HTMLElement>('[data-testid="dropdown"]') as HTMLElement;
		const content = surface.firstElementChild as HTMLElement;

		// A sheet fixed to the bottom of the viewport, as wide as it, raised over the page; its content is padded instead
		await expectComputed(surface, 'position', 'fixed');
		await expectComputed(surface, 'bottom', '0px');
		await expectComputed(surface, 'left', '0px');
		await expectComputed(surface, 'z-index', '2');
		await expectComputed(surface, 'width', `${window.innerWidth}px`);
		await expectComputed(surface, 'padding-top', '0px');
		await expectComputed(surface, 'max-height', `${window.innerHeight * 0.8}px`);
		await expectComputed(content, 'padding-top', '16px');
		await expectComputed(content, 'padding-bottom', '16px');
	},
};
