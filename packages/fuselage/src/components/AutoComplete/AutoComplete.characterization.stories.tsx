import type { Meta, StoryObj } from '@storybook/react';
import { createRef, useState } from 'react';
import { expect, fireEvent, fn, userEvent, waitFor, within } from 'storybook/test';

import { ariaSnapshot, classContract, expectForwards } from '../../testing/g0.js';
import AutoComplete from './AutoComplete.js';

// G0 characterization of AutoComplete on its develop implementation. A rewrite passes these unedited, in jest and in the
// compiled zero-runtime Storybook; see src/testing/README.md. The options render in a portal, so the specs that open them
// query `document.body`.
export default {
	title: 'Characterization/AutoComplete',
	component: AutoComplete,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof AutoComplete>;

type Story = StoryObj<typeof AutoComplete>;

// jsdom has no ResizeObserver, which the list's positioning reads
const stubResizeObserver = () => {
	window.ResizeObserver ??= class {
		observe = () => undefined;

		unobserve = () => undefined;

		disconnect = () => undefined;
	};
};

const options = [
	{ value: 'a', label: 'Alpha' },
	{ value: 'b', label: 'Bravo' },
	{ value: 'c', label: 'Charlie' },
];

const body = () => within(document.body);

// The first element the story renders: the browser build can put a style element before it
const storyRoot = (canvas: HTMLElement) =>
	[...canvas.children].find((child) => !['STYLE', 'SCRIPT', 'LINK'].includes(child.tagName)) as HTMLElement;

const inputRef = createRef<HTMLInputElement>();
const onChange = fn();
const handlers = { onBlur: fn(), onKeyUp: fn() };

export const Forwarding: Story = {
	render: () => (
		<AutoComplete
			{...{ ref: inputRef }}
			filter=''
			options={options}
			onChange={onChange}
			className='consumer-class'
			id='autocomplete-id'
			title='autocomplete title'
			data-qa='autocomplete-qa'
			data-anything='anything'
			aria-label='autocomplete label'
			name='field'
			placeholder='Search'
			{...handlers}
		/>
	),
	play: async ({ canvasElement }) => {
		const input = canvasElement.querySelector('input') as HTMLInputElement;
		await expectForwards(canvasElement, input, {
			'className': 'consumer-class',
			'id': 'autocomplete-id',
			'title': 'autocomplete title',
			'data-qa': 'autocomplete-qa',
			'data-anything': 'anything',
			'aria-label': 'autocomplete label',
			'ref': inputRef,
			handlers,
		});
		await expect(input).toHaveAttribute('name', 'field');
		await expect(input).toHaveAttribute('placeholder', 'Search');
	},
};

export const ClickFocusesTheInput: Story = {
	render: () => <AutoComplete aria-label='Focus' filter='' options={options} onChange={onChange} />,
	play: async ({ canvasElement }) => {
		const root = storyRoot(canvasElement);
		const input = canvasElement.querySelector('input') as HTMLInputElement;
		root.click();
		await expect(input).toHaveFocus();
	},
};

export const FocusAloneLeavesTheListClosed: Story = {
	render: () => <AutoComplete aria-label='Open' filter='' options={options} onChange={onChange} />,
	play: async ({ canvasElement }) => {
		stubResizeObserver();
		const input = canvasElement.querySelector('input') as HTMLInputElement;

		input.focus();
		await expect(input).toHaveFocus();
		// the list's visibility settles after a short debounce
		await new Promise((resolve) => setTimeout(resolve, 50));
		await expect(body().queryByRole('listbox')).not.toBeInTheDocument();

		storyRoot(canvasElement).click();
		await expect(await body().findByRole('listbox')).toBeInTheDocument();
	},
};

export const FilterAndSelect: Story = {
	render: () => <Harness />,
	play: async ({ canvasElement }) => {
		stubResizeObserver();
		const input = canvasElement.querySelector('input') as HTMLInputElement;

		input.focus();
		await fireEvent.change(input, { target: { value: 'br' } });
		await waitFor(() => expect(canvasElement.querySelector('[data-testid="filter"]')).toHaveTextContent('br'));

		// the cursor reads `keyCode`, which `userEvent.keyboard` leaves unset
		await fireEvent.keyDown(input, { key: 'ArrowDown', keyCode: 40 });
		await fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 });
		await expect(onChange).toHaveBeenLastCalledWith('b');
		await waitFor(() => expect(canvasElement.querySelector('[data-testid="filter"]')).toHaveTextContent(''));
	},
};

function Harness({ multiple }: { multiple?: boolean }) {
	const [filter, setFilter] = useState('');
	const [value, setValue] = useState<string | string[]>(multiple ? [] : '');

	return (
		<>
			<AutoComplete
				aria-label='Letters'
				filter={filter}
				setFilter={setFilter}
				options={options}
				value={value}
				multiple={multiple}
				onChange={(next) => {
					onChange(next);
					setValue(next);
				}}
			/>
			<output data-testid='filter'>{filter}</output>
		</>
	);
}

export const SelectWithThePointer: Story = {
	render: () => <Harness multiple />,
	play: async ({ canvasElement }) => {
		stubResizeObserver();
		const user = userEvent.setup();
		const input = canvasElement.querySelector('input') as HTMLInputElement;

		await user.click(input);
		await user.pointer({ keys: '[MouseLeft>]', target: await body().findByRole('option', { name: 'Charlie' }) });
		await expect(onChange).toHaveBeenLastCalledWith(['c']);
		await waitFor(() => expect(within(canvasElement).getByRole('button', { name: 'Charlie' })).toBeInTheDocument());

		await user.click(within(canvasElement).getByRole('button', { name: 'Charlie' }));
		await expect(onChange).toHaveBeenLastCalledWith([]);
	},
};

const onDisabledChange = fn();

export const Disabled: Story = {
	render: () => <AutoComplete aria-label='Off' filter='' options={options} onChange={onDisabledChange} disabled />,
	play: async ({ canvasElement }) => {
		stubResizeObserver();
		const input = canvasElement.querySelector('input') as HTMLInputElement;
		await expect(input).toBeDisabled();
		// the browser refuses a pointer on a disabled field; the click and typing are there to show nothing reacts
		const user = userEvent.setup({ pointerEventsCheck: 0 });
		await user.click(input);
		await user.keyboard('Alpha');
		await expect(input).not.toHaveFocus();
		await expect(onDisabledChange).not.toHaveBeenCalled();
	},
};

const everyVariation = (
	<>
		<AutoComplete aria-label='Empty' filter='' options={options} onChange={onChange} placeholder='Search' />
		<AutoComplete aria-label='Selected' filter='' options={options} onChange={onChange} value='a' />
		<AutoComplete aria-label='Multiple' filter='' options={options} onChange={onChange} value={['a', 'b']} multiple />
		<AutoComplete aria-label='Error' filter='' options={options} onChange={onChange} error />
		<AutoComplete aria-label='Disabled' filter='' options={options} onChange={onChange} disabled />
	</>
);

export const AriaTree: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(ariaSnapshot(canvasElement)).toBe(
			[
				'- group:',
				'  - textbox "Empty"',
				'- group:',
				'  - textbox "Selected"',
				'  - button "Alpha"',
				'- group:',
				'  - textbox "Multiple"',
				'  - button "Alpha"',
				'  - button "Bravo"',
				'- group:',
				'  - textbox "Error"',
				'- group:',
				'  - textbox "Disabled" [disabled]',
			].join('\n'),
		);
	},
};

export const ClassContract: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div[0]: rcx-autocomplete rcx-box rcx-box--animated rcx-box--full',
				'root > div[0] > div[0]: rcx-box rcx-box--full',
				'root > div[0] > div[0] > input: rcx-autocomplete__input rcx-box rcx-box--animated rcx-box--full rcx-input-box rcx-input-box--undecorated',
				'root > div[0] > div[1]: rcx-autocomplete__addon rcx-box rcx-box--full',
				'root > div[0] > div[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-magnifier',
				'root > div[1]: rcx-autocomplete rcx-box rcx-box--animated rcx-box--full',
				'root > div[1] > div[0]: rcx-box rcx-box--full',
				'root > div[1] > div[0] > input: rcx-autocomplete__input rcx-box rcx-box--animated rcx-box--full rcx-input-box rcx-input-box--undecorated',
				'root > div[1] > div[0] > button: rcx-box rcx-chip',
				'root > div[1] > div[0] > button > span: rcx-box rcx-chip__text',
				'root > div[1] > div[0] > button > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-cross',
				'root > div[1] > div[1]: rcx-autocomplete__addon rcx-box rcx-box--full',
				'root > div[1] > div[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-magnifier',
				'root > div[2]: rcx-autocomplete rcx-box rcx-box--animated rcx-box--full',
				'root > div[2] > div[0]: rcx-box rcx-box--full',
				'root > div[2] > div[0] > input: rcx-autocomplete__input rcx-box rcx-box--animated rcx-box--full rcx-input-box rcx-input-box--undecorated',
				'root > div[2] > div[0] > button[0]: rcx-box rcx-chip',
				'root > div[2] > div[0] > button[0] > span: rcx-box rcx-chip__text',
				'root > div[2] > div[0] > button[0] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-cross',
				'root > div[2] > div[0] > button[1]: rcx-box rcx-chip',
				'root > div[2] > div[0] > button[1] > span: rcx-box rcx-chip__text',
				'root > div[2] > div[0] > button[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-cross',
				'root > div[2] > div[1]: rcx-autocomplete__addon rcx-box rcx-box--full',
				'root > div[2] > div[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-magnifier',
				'root > div[3]: rcx-autocomplete rcx-box rcx-box--animated rcx-box--full rcx-select--invalid',
				'root > div[3] > div[0]: rcx-box rcx-box--full',
				'root > div[3] > div[0] > input: rcx-autocomplete__input rcx-box rcx-box--animated rcx-box--full rcx-input-box rcx-input-box--undecorated',
				'root > div[3] > div[1]: rcx-autocomplete__addon rcx-box rcx-box--full',
				'root > div[3] > div[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-magnifier',
				'root > div[4]: rcx-autocomplete rcx-box rcx-box--animated rcx-box--full rcx-select--disabled',
				'root > div[4] > div[0]: rcx-box rcx-box--full',
				'root > div[4] > div[0] > input: rcx-autocomplete__input rcx-box rcx-box--animated rcx-box--full rcx-input-box rcx-input-box--undecorated',
				'root > div[4] > div[1]: rcx-autocomplete__addon rcx-box rcx-box--full',
				'root > div[4] > div[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-magnifier',
			].join('\n'),
		);
	},
};
