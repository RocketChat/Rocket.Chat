import type { Meta, StoryObj } from '@storybook/react';
import { createRef, useState } from 'react';
import { expect, userEvent, waitFor } from 'storybook/test';

import { ariaSnapshot, classContract, computed, expectComputed, expectForwards, expectTabOrder, isJsdom } from '../../testing/g0.js';
import { IconButton } from '../Button/index.js';
import { StepperButton, StepperValue } from '../Stepper/index.js';
import StepperCollapsed from './StepperCollapsed.js';

// G0 characterization of StepperCollapsed. A rewrite passes these unedited, in jest and in the compiled zero-runtime
// Storybook; see src/testing/README.md.
export default {
	title: 'Characterization/StepperCollapsed',
	component: StepperCollapsed,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof StepperCollapsed>;

type Story = StoryObj<typeof StepperCollapsed>;

const noop = () => undefined;
const forwardedRef = createRef<HTMLDivElement>();

const buttonNamed = (canvas: HTMLElement, name: string) => {
	const button = [...canvas.querySelectorAll('button')].find(
		(element) => (element.getAttribute('aria-label') ?? element.textContent) === name,
	);
	if (!button) throw new Error(`No button is named ${name}`);
	return button;
};

const partOf = (canvas: HTMLElement, part: string) => {
	const element = canvas.querySelector<HTMLElement>(`.rcx-stepper-collapsed${part}`);
	if (!element) throw new Error(`No .rcx-stepper-collapsed${part}`);
	return element;
};

// The folded part is inert: out of the tab order and the accessibility tree
const isInert = (element: Element) => element.closest('[inert]') !== null;

const Zoom = ({ stepUp = true, disabled }: { stepUp?: boolean; disabled?: boolean }) => {
	const [expanded, setExpanded] = useState(false);

	return (
		<>
			<StepperCollapsed
				icon='magnifier'
				aria-label='Zoom'
				disabled={disabled}
				expanded={expanded}
				onExpandedChange={setExpanded}
				extra={<IconButton variant='secondary' size='large' icon='undo' aria-label='Reset zoom' onPress={() => setExpanded(false)} />}
			>
				<StepperButton icon='h-bar' aria-label='Zoom out' />
				<StepperValue>100%</StepperValue>
				<StepperButton icon='plus' aria-label='Zoom in' disabled={!stepUp} />
			</StepperCollapsed>
			<button type='button' onClick={() => setExpanded(true)}>
				Expand elsewhere
			</button>
		</>
	);
};

export const Forwarding: Story = {
	render: () => (
		<StepperCollapsed
			ref={forwardedRef}
			className='consumer-class'
			id='collapsed-id'
			title='collapsed title'
			data-qa='collapsed-qa'
			data-anything='anything'
			icon='magnifier'
			aria-label='Zoom'
			expanded={false}
			onExpandedChange={noop}
		>
			<StepperButton icon='h-bar' aria-label='Zoom out' />
			<StepperValue>100%</StepperValue>
			<StepperButton icon='plus' aria-label='Zoom in' />
		</StepperCollapsed>
	),
	play: async ({ canvasElement }) => {
		await expectForwards(canvasElement, '.rcx-stepper-collapsed', {
			'className': 'consumer-class',
			'id': 'collapsed-id',
			'title': 'collapsed title',
			'data-qa': 'collapsed-qa',
			'data-anything': 'anything',
			'ref': forwardedRef,
		});
		// The name goes to the button and to the stepper, never to the element around them
		await expect(partOf(canvasElement, '')).not.toHaveAttribute('aria-label');
		await expect(buttonNamed(canvasElement, 'Zoom')).toHaveAttribute('aria-expanded', 'false');
		await expect(canvasElement.querySelector('[role="group"]')).toHaveAttribute('aria-label', 'Zoom');
	},
};

export const ExpandsFromTheKeyboard: Story = {
	render: () => <Zoom />,
	play: async ({ canvasElement }) => {
		const trigger = buttonNamed(canvasElement, 'Zoom');
		const content = canvasElement.ownerDocument.getElementById(trigger.getAttribute('aria-controls') ?? '');

		await expect(content).toContainElement(buttonNamed(canvasElement, 'Zoom in'));
		await expect(content).toContainElement(buttonNamed(canvasElement, 'Reset zoom'));
		await expect(isInert(trigger)).toBe(false);
		await expect(isInert(buttonNamed(canvasElement, 'Zoom in'))).toBe(true);
		await expect(isInert(buttonNamed(canvasElement, 'Reset zoom'))).toBe(true);

		trigger.focus();
		await userEvent.keyboard('{Enter}');

		await expect(trigger).toHaveAttribute('aria-expanded', 'true');
		await expect(buttonNamed(canvasElement, 'Zoom in')).toHaveFocus();
		await expect(isInert(trigger)).toBe(true);
		await expect(isInert(buttonNamed(canvasElement, 'Zoom in'))).toBe(false);
		await expect(isInert(buttonNamed(canvasElement, 'Reset zoom'))).toBe(false);
		await expectTabOrder([
			buttonNamed(canvasElement, 'Reset zoom'),
			buttonNamed(canvasElement, 'Zoom out'),
			buttonNamed(canvasElement, 'Zoom in'),
		]);
	},
};

export const FoldsBackFromInside: Story = {
	render: () => <Zoom />,
	play: async ({ canvasElement }) => {
		const trigger = buttonNamed(canvasElement, 'Zoom');

		await userEvent.click(trigger);
		await expect(buttonNamed(canvasElement, 'Zoom in')).toHaveFocus();
		await userEvent.click(buttonNamed(canvasElement, 'Reset zoom'));

		await expect(trigger).toHaveAttribute('aria-expanded', 'false');
		await expect(trigger).toHaveFocus();
		await expect(isInert(buttonNamed(canvasElement, 'Zoom in'))).toBe(true);
	},
};

export const EntersStepDownAtTheMaximum: Story = {
	render: () => <Zoom stepUp={false} />,
	play: async ({ canvasElement }) => {
		await userEvent.click(buttonNamed(canvasElement, 'Zoom'));

		await expect(buttonNamed(canvasElement, 'Zoom out')).toHaveFocus();
	},
};

export const StaysFoldedWhileDisabled: Story = {
	render: () => <Zoom disabled />,
	play: async ({ canvasElement }) => {
		const trigger = buttonNamed(canvasElement, 'Zoom');
		await expect(trigger).toBeDisabled();

		// The browser refuses a pointer on a disabled button; the click is there to show nothing reacts
		await userEvent.setup({ pointerEventsCheck: 0 }).click(trigger);

		await expect(trigger).toHaveAttribute('aria-expanded', 'false');
		await expect(isInert(buttonNamed(canvasElement, 'Zoom in'))).toBe(true);
	},
};

export const LeavesTheFocusWhenTheCallerExpands: Story = {
	render: () => <Zoom />,
	play: async ({ canvasElement }) => {
		const elsewhere = buttonNamed(canvasElement, 'Expand elsewhere');

		await userEvent.click(elsewhere);

		await expect(buttonNamed(canvasElement, 'Zoom')).toHaveAttribute('aria-expanded', 'true');
		await expect(elsewhere).toHaveFocus();
	},
};

export const Layout: Story = {
	render: () => <Zoom />,
	play: async ({ canvasElement }) => {
		if (isJsdom()) return;
		const root = partOf(canvasElement, '');
		const trigger = partOf(canvasElement, '__trigger');
		const content = partOf(canvasElement, '__content');
		const controls = partOf(canvasElement, '__controls');
		const width = (element: Element) => Math.round(element.getBoundingClientRect().width);

		// Folded, it is as wide as its button, and the stepper takes no room
		await expect(width(root)).toBe(width(buttonNamed(canvasElement, 'Zoom')));
		await expect(computed(content, 'width')).toBe('0px');
		await expect(computed(content, 'opacity')).toBe('0');
		await expect(computed(trigger, 'opacity')).toBe('1');

		await userEvent.click(buttonNamed(canvasElement, 'Zoom'));

		// Unfolded, it is as wide as the stepper and its extra control, and the button is faded out under them
		await expectComputed(trigger, 'opacity', '0');
		await expectComputed(content, 'opacity', '1');
		await waitFor(() => expect(width(root)).toBe(width(controls)));
		await expect(width(root)).toBeGreaterThan(width(buttonNamed(canvasElement, 'Zoom')));
		await expect(computed(controls, 'column-gap')).toBe('8px');
		await expect(computed(controls, 'align-items')).toBe('center');
	},
};

const everyVariation = (
	<>
		{(['small', 'medium', 'large'] as const).map((size) => (
			<StepperCollapsed
				key={size}
				size={size}
				icon='magnifier'
				aria-label={`Zoom ${size}`}
				expanded={size !== 'small'}
				onExpandedChange={noop}
				extra={size === 'large' ? <IconButton variant='secondary' size={size} icon='undo' aria-label='Reset zoom' /> : undefined}
			>
				<StepperButton icon='h-bar' aria-label='Zoom out' />
				<StepperValue>125%</StepperValue>
				<StepperButton icon='plus' aria-label='Zoom in' />
			</StepperCollapsed>
		))}
	</>
);

// The snapshot walks the DOM and doesn't model `inert`, so it lists the folded part too; ExpandsFromTheKeyboard pins
// which part is inert
export const AriaTree: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(ariaSnapshot(canvasElement)).toBe(
			[
				'- button "Zoom small" [expanded=false]',
				'- group "Zoom small":',
				'  - button "Zoom out"',
				'  - status:',
				'    - text: "125%"',
				'  - button "Zoom in"',
				'- button "Zoom medium" [expanded]',
				'- group "Zoom medium":',
				'  - button "Zoom out"',
				'  - status:',
				'    - text: "125%"',
				'  - button "Zoom in"',
				'- button "Zoom large" [expanded]',
				'- button "Reset zoom"',
				'- group "Zoom large":',
				'  - button "Zoom out"',
				'  - status:',
				'    - text: "125%"',
				'  - button "Zoom in"',
			].join('\n'),
		);
	},
};

export const ClassContract: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div[0]: rcx-stepper-collapsed',
				'root > div[0] > div[0]: rcx-stepper-collapsed__trigger',
				'root > div[0] > div[0] > button: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary rcx-button--small-square rcx-button--square',
				'root > div[0] > div[0] > button > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-magnifier',
				'root > div[0] > div[1]: rcx-stepper-collapsed__content',
				'root > div[0] > div[1] > div: rcx-stepper-collapsed__controls',
				'root > div[0] > div[1] > div > div: rcx-stepper rcx-stepper--small',
				'root > div[0] > div[1] > div > div > button[0]: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary rcx-button--small-square rcx-button--square rcx-stepper__button',
				'root > div[0] > div[1] > div > div > button[0] > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-h-bar',
				'root > div[0] > div[1] > div > div > output: rcx-stepper__value',
				'root > div[0] > div[1] > div > div > button[1]: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary rcx-button--small-square rcx-button--square rcx-stepper__button',
				'root > div[0] > div[1] > div > div > button[1] > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-plus',
				'root > div[1]: rcx-stepper-collapsed rcx-stepper-collapsed--expanded',
				'root > div[1] > div[0]: rcx-stepper-collapsed__trigger',
				'root > div[1] > div[0] > button: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary rcx-button--medium-square rcx-button--square',
				'root > div[1] > div[0] > button > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-magnifier',
				'root > div[1] > div[1]: rcx-stepper-collapsed__content',
				'root > div[1] > div[1] > div: rcx-stepper-collapsed__controls',
				'root > div[1] > div[1] > div > div: rcx-stepper rcx-stepper--medium',
				'root > div[1] > div[1] > div > div > button[0]: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary rcx-button--medium-square rcx-button--square rcx-stepper__button',
				'root > div[1] > div[1] > div > div > button[0] > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-h-bar',
				'root > div[1] > div[1] > div > div > output: rcx-stepper__value',
				'root > div[1] > div[1] > div > div > button[1]: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary rcx-button--medium-square rcx-button--square rcx-stepper__button',
				'root > div[1] > div[1] > div > div > button[1] > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-plus',
				'root > div[2]: rcx-stepper-collapsed rcx-stepper-collapsed--expanded',
				'root > div[2] > div[0]: rcx-stepper-collapsed__trigger',
				'root > div[2] > div[0] > button: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary rcx-button--large-square rcx-button--square',
				'root > div[2] > div[0] > button > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-magnifier',
				'root > div[2] > div[1]: rcx-stepper-collapsed__content',
				'root > div[2] > div[1] > div: rcx-stepper-collapsed__controls',
				'root > div[2] > div[1] > div > button: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary rcx-button--large-square rcx-button--square',
				'root > div[2] > div[1] > div > button > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-undo',
				'root > div[2] > div[1] > div > div: rcx-stepper rcx-stepper--large',
				'root > div[2] > div[1] > div > div > button[0]: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary rcx-button--large-square rcx-button--square rcx-stepper__button',
				'root > div[2] > div[1] > div > div > button[0] > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-h-bar',
				'root > div[2] > div[1] > div > div > output: rcx-stepper__value',
				'root > div[2] > div[1] > div > div > button[1]: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary rcx-button--large-square rcx-button--square rcx-stepper__button',
				'root > div[2] > div[1] > div > div > button[1] > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-plus',
			].join('\n'),
		);
	},
};
