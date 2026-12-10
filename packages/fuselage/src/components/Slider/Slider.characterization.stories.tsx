import type { Meta, StoryObj } from '@storybook/react';
import { createRef, useState } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import Slider from './Slider.js';
import { ariaSnapshot, classContract, expectForwards } from '../../testing/g0.js';

// G0 characterization of Slider on its develop implementation. A rewrite passes these unedited, in jest and in the compiled
// zero-runtime Storybook; see src/testing/README.md.
export default {
	title: 'Characterization/Slider',
	component: Slider,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof Slider>;

type Story = StoryObj<typeof Slider>;

const forwardedRef = createRef<HTMLDivElement>();

export const Forwarding: Story = {
	render: () => <Slider ref={forwardedRef} className='consumer-class' aria-label='slider label' defaultValue={20} />,
	play: async ({ canvasElement }) => {
		await expectForwards(canvasElement, '.rcx-slider', {
			'className': 'consumer-class',
			'aria-label': 'slider label',
			'ref': forwardedRef,
		});
		await expect(canvasElement.querySelector('.rcx-slider')).toHaveAttribute('role', 'group');
	},
};

export const ExternalLabel: Story = {
	render: () => (
		<>
			<span id='volume-label'>Volume</span>
			<Slider id='slider-input' aria-labelledby='volume-label' defaultValue={30} />
		</>
	),
	play: async ({ canvasElement }) => {
		// The id names the group, which the thumb's input points at
		const group = canvasElement.querySelector('.rcx-slider');
		await expect(group).toHaveAttribute('id', 'slider-input');
		await expect(within(canvasElement).getByRole('slider')).toHaveAttribute('aria-labelledby', 'slider-input');
	},
};

export const Output: Story = {
	render: () => (
		<>
			<Slider aria-label='with label' label='Volume' defaultValue={25} />
			<Slider aria-label='output only' defaultValue={40} />
			<Slider aria-label='no output' label='Hidden output' showOutput={false} defaultValue={10} />
			<Slider aria-label='range' label='Range' multiThumb defaultValue={[20, 80]} />
			<Slider aria-label='percent' formatOptions={{ style: 'percent' }} maxValue={1} step={0.1} defaultValue={0.5} />
		</>
	),
	play: async ({ canvasElement }) => {
		const outputs = within(canvasElement).getAllByTestId('slider-output');
		await expect(outputs.map((output) => output.textContent)).toEqual(['25', '40', '20 - 80', '50%']);
		await expect(within(canvasElement).getByText('Volume').tagName).toBe('LABEL');
		await expect(within(canvasElement).getByText('Hidden output')).toBeInTheDocument();
	},
};

export const Keyboard: Story = {
	render: () => <Slider aria-label='keyboard' defaultValue={50} step={5} />,
	play: async ({ canvasElement }) => {
		const user = userEvent.setup();
		const input = within(canvasElement).getByRole('slider');
		const output = within(canvasElement).getByTestId('slider-output');

		await user.tab();
		await expect(input).toHaveFocus();
		await user.keyboard('{ArrowRight}');
		await waitFor(() => expect(output).toHaveTextContent('55'));
		await user.keyboard('{ArrowLeft}{ArrowLeft}');
		await waitFor(() => expect(output).toHaveTextContent('45'));
		await user.keyboard('{ArrowUp}');
		await waitFor(() => expect(output).toHaveTextContent('50'));
		await user.keyboard('{ArrowDown}');
		await waitFor(() => expect(output).toHaveTextContent('45'));
		await user.keyboard('{End}');
		await waitFor(() => expect(output).toHaveTextContent('100'));
		await user.keyboard('{Home}');
		await waitFor(() => expect(output).toHaveTextContent('0'));
		await expect(input).toHaveValue('0');
	},
};

const onChange = fn();

function Controlled() {
	const [value, setValue] = useState(10);

	return (
		<Slider
			aria-label='controlled'
			value={value}
			onChange={(next) => {
				onChange(next);
				setValue(next);
			}}
		/>
	);
}

export const ControlledChange: Story = {
	render: () => <Controlled />,
	play: async ({ canvasElement }) => {
		onChange.mockClear();
		const user = userEvent.setup();
		await user.tab();
		await user.keyboard('{ArrowRight}');
		await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(11));
		await expect(within(canvasElement).getByRole('slider')).toHaveValue('11');
	},
};

const onDisabledChange = fn();

export const Disabled: Story = {
	render: () => <Slider aria-label='disabled' disabled value={30} onChange={onDisabledChange} />,
	play: async ({ canvasElement }) => {
		onDisabledChange.mockClear();
		const user = userEvent.setup();
		const input = within(canvasElement).getByRole('slider');

		await expect(input).toBeDisabled();
		await user.tab();
		await expect(input).not.toHaveFocus();
		await user.click(input);
		await expect(onDisabledChange).not.toHaveBeenCalled();
		await expect(within(canvasElement).getByTestId('slider-output')).toHaveTextContent('30');
	},
};

const everyVariation = (
	<div>
		<Slider aria-label='horizontal' label='Horizontal' defaultValue={25} />
		<Slider aria-label='vertical' orientation='vertical' defaultValue={25} />
		<Slider aria-label='range' multiThumb defaultValue={[10, 90]} />
		<Slider aria-label='disabled' disabled defaultValue={50} />
		<Slider aria-label='bare' showOutput={false} defaultValue={5} />
	</div>
);

export const AriaTree: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(ariaSnapshot(canvasElement)).toBe(
			[
				'- group "horizontal Horizontal":',
				'  - text: "Horizontal"',
				'  - text: "25"',
				'  - slider "Horizontal"',
				'- group "vertical":',
				'  - text: "25"',
				'  - slider "vertical"',
				'- group "range":',
				'  - text: "10 - 90"',
				'  - slider "range"',
				'  - slider "range"',
				'- group "disabled":',
				'  - text: "50"',
				'  - slider "disabled" [disabled]',
				'- group "bare":',
				'  - slider "bare"',
			].join('\n'),
		);
	},
};

export const ClassContract: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div > div[0]: rcx-slider rcx-slider--horizontal',
				'root > div > div[0] > div[0]: rcx-slider__head rcx-slider__head--horizontal',
				'root > div > div[0] > div[0] > label[0]: rcx-box rcx-box--full rcx-label',
				'root > div > div[0] > div[0] > label[1]: rcx-box rcx-box--full rcx-label',
				'root > div > div[0] > div[0] > label[1] > span: rcx-box rcx-box--full rcx-label',
				'root > div > div[0] > div[1]: rcx-slider__track rcx-slider__track--horizontal rcx-slider__track--single',
				'root > div > div[0] > div[1] > div: rcx-slider__thumb rcx-slider__thumb--horizontal',
				'root > div > div[1]: rcx-slider rcx-slider--vertical',
				'root > div > div[1] > label: rcx-box rcx-box--full rcx-label',
				'root > div > div[1] > label > span: rcx-box rcx-box--full rcx-label',
				'root > div > div[1] > div: rcx-slider__track rcx-slider__track--single rcx-slider__track--vertical',
				'root > div > div[1] > div > div: rcx-slider__thumb rcx-slider__thumb--vertical',
				'root > div > div[2]: rcx-slider rcx-slider--horizontal',
				'root > div > div[2] > label: rcx-box rcx-box--full rcx-label',
				'root > div > div[2] > label > span: rcx-box rcx-box--full rcx-label',
				'root > div > div[2] > div: rcx-slider__track rcx-slider__track--horizontal rcx-slider__track--multi',
				'root > div > div[2] > div > div[0]: rcx-slider__thumb rcx-slider__thumb--horizontal',
				'root > div > div[2] > div > div[1]: rcx-slider__thumb rcx-slider__thumb--horizontal',
				'root > div > div[3]: rcx-slider rcx-slider--horizontal',
				'root > div > div[3] > label: rcx-box rcx-box--full rcx-label',
				'root > div > div[3] > label > span: rcx-box rcx-box--full rcx-label',
				'root > div > div[3] > div: rcx-slider__track rcx-slider__track--disabled rcx-slider__track--horizontal rcx-slider__track--single',
				'root > div > div[3] > div > div: rcx-slider__thumb rcx-slider__thumb--disabled rcx-slider__thumb--horizontal',
				'root > div > div[4]: rcx-slider rcx-slider--horizontal',
				'root > div > div[4] > div: rcx-slider__track rcx-slider__track--horizontal rcx-slider__track--single',
				'root > div > div[4] > div > div: rcx-slider__thumb rcx-slider__thumb--horizontal',
			].join('\n'),
		);
	},
};
