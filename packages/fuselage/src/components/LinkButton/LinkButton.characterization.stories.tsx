import type { Meta, StoryObj } from '@storybook/react';
import { createRef } from 'react';
import { expect, fn } from 'storybook/test';

import LinkButton from './LinkButton.js';
import { ariaSnapshot, classContract, expectForwards, expectKeyboardActivation } from '../../testing/g0.js';

// G0 characterization of LinkButton on its develop implementation. A rewrite passes these unedited, in jest and in the compiled
// zero-runtime Storybook; see src/testing/README.md.
export default {
	title: 'Characterization/LinkButton',
	component: LinkButton,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof LinkButton>;

type Story = StoryObj<typeof LinkButton>;

const onClick = fn();
const onFocus = fn();
const forwardedRef = createRef<HTMLButtonElement>();

export const Forwarding: Story = {
	render: () => (
		<LinkButton
			ref={forwardedRef}
			className='consumer-class'
			id='link-button-id'
			title='link button title'
			data-qa='link-button-qa'
			data-anything='anything'
			aria-label='link button label'
			onClick={onClick}
			onFocus={onFocus}
		>
			Resend
		</LinkButton>
	),
	play: async ({ canvasElement }) => {
		await expectForwards(canvasElement, 'button', {
			'className': 'consumer-class',
			'id': 'link-button-id',
			'title': 'link button title',
			'data-qa': 'link-button-qa',
			'data-anything': 'anything',
			'aria-label': 'link button label',
			'ref': forwardedRef,
			'handlers': { onClick, onFocus },
		});
	},
};

const onType = fn();
const onDisabledClick = fn();

export const TypeAndStates: Story = {
	render: () => (
		<form onSubmit={(event) => event.preventDefault()}>
			<LinkButton onClick={onType}>Default</LinkButton>
			<LinkButton type='submit'>Submit</LinkButton>
			<LinkButton disabled onClick={onDisabledClick}>
				Disabled
			</LinkButton>
		</form>
	),
	play: async ({ canvasElement }) => {
		const [plain, submit, disabled] = [...canvasElement.querySelectorAll('button')];
		await expect(plain).toHaveAttribute('type', 'button');
		await expect(submit).toHaveAttribute('type', 'submit');
		await expectKeyboardActivation(plain, onType);

		disabled.click();
		await expect(onDisabledClick).not.toHaveBeenCalled();
	},
};

const everyVariation = (
	<p>
		Did not get it? <LinkButton>Resend</LinkButton> or <LinkButton disabled>wait</LinkButton>.
	</p>
);

export const AriaTree: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(ariaSnapshot(canvasElement)).toBe(
			['- text: "Did not get it?"', '- button "Resend"', '- text: "or"', '- button "wait" [disabled]', '- text: "."'].join('\n'),
		);
	},
};

export const ClassContract: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(classContract(canvasElement)).toBe(
			['root > p > button[0]: rcx-link-button', 'root > p > button[1]: rcx-link-button'].join('\n'),
		);
	},
};
