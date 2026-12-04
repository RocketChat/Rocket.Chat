import type { Meta, StoryObj } from '@storybook/react';
import { createRef } from 'react';
import { expect, fn } from 'storybook/test';

import Stepper from './Stepper';
import StepperButton from './StepperButton';
import StepperValue from './StepperValue';
import { ariaSnapshot, classContract, expectForwards, expectKeyboardActivation, expectTabOrder } from '../../testing/g0';

// G0 characterization of Stepper, StepperButton and StepperValue. A rewrite passes these unedited, in jest and in the
// compiled zero-runtime Storybook; see src/testing/README.md.
export default {
	title: 'Characterization/Stepper',
	component: Stepper,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof Stepper>;

type Story = StoryObj<typeof Stepper>;

const onClick = fn();
const onBack = fn();
const onForward = fn();
const onValueClick = fn();
const forwardedRef = createRef<HTMLDivElement>();
const buttonRef = createRef<HTMLButtonElement>();
const valueRef = createRef<HTMLOutputElement>();

export const Forwarding: Story = {
	render: () => (
		<Stepper
			ref={forwardedRef}
			className='consumer-class'
			id='stepper-id'
			title='stepper title'
			data-qa='stepper-qa'
			data-anything='anything'
			aria-label='Zoom'
			onClick={onClick}
		>
			<StepperButton
				ref={buttonRef}
				icon='h-bar'
				className='consumer-button'
				id='button-id'
				title='button title'
				data-qa='button-qa'
				data-anything='button-anything'
				aria-label='Zoom out'
				onPress={onBack}
			/>
			<StepperValue
				ref={valueRef}
				className='consumer-value'
				id='value-id'
				title='value title'
				data-qa='value-qa'
				data-anything='value-anything'
				onClick={onValueClick}
			>
				125%
			</StepperValue>
		</Stepper>
	),
	play: async ({ canvasElement }) => {
		await expectForwards(canvasElement, '.rcx-stepper', {
			'className': 'consumer-class',
			'id': 'stepper-id',
			'title': 'stepper title',
			'data-qa': 'stepper-qa',
			'data-anything': 'anything',
			'aria-label': 'Zoom',
			'ref': forwardedRef,
			'handlers': { onClick },
		});
		await expectForwards(canvasElement, '.rcx-stepper__button', {
			'className': 'consumer-button',
			'id': 'button-id',
			'title': 'button title',
			'data-qa': 'button-qa',
			'data-anything': 'button-anything',
			'aria-label': 'Zoom out',
			'ref': buttonRef,
			'handlers': { onClick: onBack },
		});
		await expectForwards(canvasElement, '.rcx-stepper__value', {
			'className': 'consumer-value',
			'id': 'value-id',
			'title': 'value title',
			'data-qa': 'value-qa',
			'data-anything': 'value-anything',
			'ref': valueRef,
			'handlers': { onClick: onValueClick },
		});
	},
};

export const Keyboard: Story = {
	render: () => (
		<Stepper aria-label='Zoom'>
			<StepperButton icon='h-bar' aria-label='Zoom out' onPress={onBack} />
			<StepperValue>125%</StepperValue>
			<StepperButton icon='plus' aria-label='Zoom in' onPress={onForward} />
		</Stepper>
	),
	play: async ({ canvasElement }) => {
		const [back, forward] = [...canvasElement.querySelectorAll('button')];
		onBack.mockClear();
		onForward.mockClear();
		await expectTabOrder([back, forward]);
		await expectKeyboardActivation(back, onBack);
		await expectKeyboardActivation(forward, onForward);
	},
};

export const DisabledSkipsTab: Story = {
	render: () => (
		<Stepper aria-label='Zoom'>
			<StepperButton icon='h-bar' aria-label='Zoom out' disabled onPress={onBack} />
			<StepperValue>50%</StepperValue>
			<StepperButton icon='plus' aria-label='Zoom in' onPress={onForward} />
		</Stepper>
	),
	play: async ({ canvasElement }) => {
		const [back, forward] = [...canvasElement.querySelectorAll('button')];
		onBack.mockClear();
		await expectTabOrder([forward]);
		back.click();
		await expect(onBack).not.toHaveBeenCalled();
		await expect(back).toBeDisabled();
	},
};

const everyVariation = (
	<>
		{(['small', 'medium', 'large'] as const).map((size) => (
			<Stepper key={size} size={size} aria-label={`Zoom ${size}`}>
				<StepperButton icon='h-bar' aria-label='Zoom out' disabled={size === 'small'} />
				<StepperValue id={`value-${size}`} width={size === 'large' ? 'wide' : undefined}>
					125%
				</StepperValue>
				<StepperButton icon='plus' aria-label='Zoom in' />
			</Stepper>
		))}
	</>
);

export const AriaTree: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(ariaSnapshot(canvasElement)).toBe(
			[
				'- group "Zoom small":',
				'  - button "Zoom out" [disabled]',
				'  - status:',
				'    - text: "125%"',
				'  - button "Zoom in"',
				'- group "Zoom medium":',
				'  - button "Zoom out"',
				'  - status:',
				'    - text: "125%"',
				'  - button "Zoom in"',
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
				'root > div[0]: rcx-stepper rcx-stepper--small',
				'root > div[0] > button[0]: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--small-square rcx-button--square rcx-stepper__button',
				'root > div[0] > button[0] > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-h-bar',
				'root > div[0] > output: rcx-stepper__value',
				'root > div[0] > output > span: rcx-text rcx-text--color-default rcx-text--font-scale-c1 rcx-text--truncate',
				'root > div[0] > button[1]: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary rcx-button--small-square rcx-button--square rcx-stepper__button',
				'root > div[0] > button[1] > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-plus',
				'root > div[1]: rcx-stepper rcx-stepper--medium',
				'root > div[1] > button[0]: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary rcx-button--medium-square rcx-button--square rcx-stepper__button',
				'root > div[1] > button[0] > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-h-bar',
				'root > div[1] > output: rcx-stepper__value',
				'root > div[1] > output > span: rcx-text rcx-text--color-default rcx-text--font-scale-c1 rcx-text--truncate',
				'root > div[1] > button[1]: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary rcx-button--medium-square rcx-button--square rcx-stepper__button',
				'root > div[1] > button[1] > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-plus',
				'root > div[2]: rcx-stepper rcx-stepper--large',
				'root > div[2] > button[0]: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary rcx-button--large-square rcx-button--square rcx-stepper__button',
				'root > div[2] > button[0] > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-h-bar',
				'root > div[2] > output: rcx-stepper__value rcx-stepper__value--wide',
				'root > div[2] > output > span: rcx-text rcx-text--color-default rcx-text--font-scale-p2 rcx-text--truncate',
				'root > div[2] > button[1]: rcx-box rcx-box--full rcx-button rcx-button--icon rcx-button--icon-secondary rcx-button--large-square rcx-button--square rcx-stepper__button',
				'root > div[2] > button[1] > span > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-plus',
			].join('\n'),
		);
	},
};
