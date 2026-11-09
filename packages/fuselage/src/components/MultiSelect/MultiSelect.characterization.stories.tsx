import type { Meta, StoryObj } from '@storybook/react';
import { createRef, useState } from 'react';
import { expect, fireEvent, fn, userEvent, waitFor, within } from 'storybook/test';

import MultiSelect from './MultiSelect.js';
import MultiSelectFiltered from './MultiSelectFiltered.js';
import { ariaSnapshot, classContract, expectForwards } from '../../testing/g0.js';
import type { SelectOption } from '../Select/index.js';

// G0 characterization of MultiSelect and MultiSelectFiltered on their develop implementation. A rewrite passes these
// unedited, in jest and in the compiled zero-runtime Storybook; see src/testing/README.md. The options render in a portal, so
// the specs that open them query `document.body`.
export default {
	title: 'Characterization/MultiSelect',
	component: MultiSelect,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof MultiSelect>;

type Story = StoryObj<typeof MultiSelect>;

// jsdom has no ResizeObserver, which the list's positioning reads
const stubResizeObserver = () => {
	window.ResizeObserver ??= class {
		observe = () => undefined;

		unobserve = () => undefined;

		disconnect = () => undefined;
	};
};

const options: SelectOption[] = [
	['a', 'Alpha'],
	['b', 'Bravo'],
	['c', 'Charlie'],
];

const body = () => within(document.body);

// The first element the story renders: the browser build can put a style element before it
const storyRoot = (canvas: HTMLElement) =>
	[...canvas.children].find((child) => !['STYLE', 'SCRIPT', 'LINK'].includes(child.tagName)) as HTMLElement;

const anchorRef = createRef<HTMLInputElement>();
const onChange = fn();
const handlers = { onKeyUp: fn(), onMouseEnter: fn() };

export const Forwarding: Story = {
	render: () => (
		<MultiSelect
			{...{ ref: anchorRef }}
			options={options}
			onChange={onChange}
			{...handlers}
			className='consumer-class'
			title='multi title'
			data-qa='multi-qa'
			data-anything='anything'
			id='multi-id'
			name='field'
			aria-label='multi label'
			aria-describedby='described-by'
			aria-required='true'
			placeholder='Pick some'
		/>
	),
	play: async ({ canvasElement }) => {
		const root = storyRoot(canvasElement);
		await expectForwards(canvasElement, root, {
			'className': 'consumer-class',
			'title': 'multi title',
			'data-qa': 'multi-qa',
			'data-anything': 'anything',
			handlers,
		});
		await expect(root).not.toHaveAttribute('id');

		const anchor = within(canvasElement).getByRole('combobox');
		await expect(anchorRef.current).toBe(anchor);
		await expect(anchor).toHaveAttribute('id', 'multi-id');
		await expect(anchor).toHaveAttribute('name', 'field');
		await expect(anchor).toHaveAttribute('aria-label', 'multi label');
		await expect(anchor).toHaveAttribute('aria-describedby', 'described-by');
		await expect(anchor).toHaveAttribute('aria-required', 'true');
		await expect(anchor).toHaveAttribute('aria-haspopup', 'listbox');
		await expect(anchor).toHaveAttribute('aria-controls', 'multi-id-listbox');
		await expect(anchor).toHaveAttribute('aria-expanded', 'false');
		await expect(anchor).toHaveTextContent('Pick some');
	},
};

export const ToggleWithThePointer: Story = {
	render: () => <MultiSelect aria-label='Letters' id='letters' options={options} onChange={onChange} />,
	play: async ({ canvasElement }) => {
		stubResizeObserver();
		const user = userEvent.setup();
		const root = storyRoot(canvasElement);
		const anchor = within(canvasElement).getByRole('combobox');

		await user.click(root);
		await waitFor(() => expect(anchor).toHaveAttribute('aria-expanded', 'true'));
		await expect(anchor).toHaveFocus();

		await user.pointer({ keys: '[MouseLeft>]', target: await body().findByRole('option', { name: 'Bravo' }) });
		await expect(onChange).toHaveBeenLastCalledWith(['b']);
		await waitFor(() => expect(within(canvasElement).getByRole('button', { name: 'Bravo' })).toBeInTheDocument());

		await user.click(within(canvasElement).getByRole('button', { name: 'Bravo' }));
		await expect(onChange).toHaveBeenLastCalledWith([]);
	},
};

export const Keyboard: Story = {
	render: () => <MultiSelect aria-label='Keys' options={options} onChange={onChange} />,
	play: async ({ canvasElement }) => {
		stubResizeObserver();
		const anchor = within(canvasElement).getByRole('combobox');
		anchor.focus();

		// the cursor reads `keyCode`, which `userEvent.keyboard` leaves unset
		await fireEvent.keyDown(anchor, { key: 'ArrowDown', keyCode: 40 });
		await waitFor(() => expect(anchor).toHaveAttribute('aria-expanded', 'true'));
		await fireEvent.keyDown(anchor, { key: 'ArrowDown', keyCode: 40 });
		await fireEvent.keyDown(anchor, { key: 'Home', keyCode: 36 });
		await fireEvent.keyDown(anchor, { key: 'Enter', keyCode: 13 });
		await expect(onChange).toHaveBeenLastCalledWith(['a']);
	},
};

export const Disabled: Story = {
	render: () => <MultiSelect aria-label='Off' options={options} onChange={onChange} disabled />,
	play: async ({ canvasElement }) => {
		await expect(within(canvasElement).getByRole('combobox')).toBeDisabled();
	},
};

export const FilteredInput: Story = {
	render: () => <FilteredHarness />,
	play: async ({ canvasElement }) => {
		stubResizeObserver();
		const user = userEvent.setup();
		const input = within(canvasElement).getByRole('combobox');
		await expect(input.tagName).toBe('INPUT');
		await expect(input).toHaveAttribute('placeholder', 'Search');
		await expect(input).toHaveAttribute('autocomplete', 'off');

		await user.type(input, 'ch');
		await waitFor(() => expect(canvasElement.querySelector('[data-testid="filter"]')).toHaveTextContent('ch'));
		await waitFor(() =>
			expect(
				body()
					.getAllByRole('option')
					.map((option) => option.textContent),
			).toEqual(['Charlie']),
		);
	},
};

function FilteredHarness() {
	const [filter, setFilter] = useState('');

	return (
		<>
			<MultiSelectFiltered
				aria-label='Filtered'
				options={options}
				onChange={onChange}
				placeholder='Search'
				filter={filter}
				setFilter={setFilter}
			/>
			<output data-testid='filter'>{filter}</output>
		</>
	);
}

const everyVariation = (
	<>
		<MultiSelect aria-label='Empty' options={options} onChange={onChange} placeholder='Pick some' />
		<MultiSelect aria-label='Selected' options={options} onChange={onChange} value={['a', 'b']} />
		<MultiSelect aria-label='Error' options={options} onChange={onChange} error='Required' />
		<MultiSelect aria-label='Disabled' options={options} onChange={onChange} disabled />
		<MultiSelectFiltered aria-label='Filtered' options={options} onChange={onChange} placeholder='Search' value={['c']} />
	</>
);

export const AriaTree: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(ariaSnapshot(canvasElement)).toBe(
			[
				'- combobox "Empty" [expanded=false] [haspopup=listbox]:',
				'  - text: "Pick some"',
				'- combobox "Selected" [expanded=false] [haspopup=listbox]',
				'- button "Alpha"',
				'- button "Bravo"',
				'- combobox "Error" [expanded=false] [haspopup=listbox]',
				'- combobox "Disabled" [disabled] [expanded=false] [haspopup=listbox]',
				'- combobox "Filtered" [expanded=false] [haspopup=listbox]',
				'- button "Charlie"',
			].join('\n'),
		);
	},
};

export const ClassContract: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div[0]: rcx-box rcx-box--animated rcx-box--full rcx-select',
				'root > div[0] > div[0]: rcx-box rcx-box--full rcx-select__field',
				'root > div[0] > div[0] > div: rcx-box rcx-box--full rcx-select__values',
				'root > div[0] > div[0] > div > button: rcx-box rcx-box--full rcx-input-box--undecorated rcx-select__focus rcx-select__focus--button',
				'root > div[0] > div[1]: rcx-box rcx-box--full rcx-select__addon',
				'root > div[0] > div[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > div[1]: rcx-box rcx-box--animated rcx-box--full rcx-select',
				'root > div[1] > div[0]: rcx-box rcx-box--full rcx-select__field',
				'root > div[1] > div[0] > div: rcx-box rcx-box--full rcx-select__values',
				'root > div[1] > div[0] > div > button[0]: rcx-box rcx-box--full rcx-input-box--undecorated rcx-select__focus rcx-select__focus--button',
				'root > div[1] > div[0] > div > button[1]: rcx-box rcx-chip',
				'root > div[1] > div[0] > div > button[1] > span: rcx-box rcx-chip__text',
				'root > div[1] > div[0] > div > button[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-cross',
				'root > div[1] > div[0] > div > button[2]: rcx-box rcx-chip',
				'root > div[1] > div[0] > div > button[2] > span: rcx-box rcx-chip__text',
				'root > div[1] > div[0] > div > button[2] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-cross',
				'root > div[1] > div[1]: rcx-box rcx-box--full rcx-select__addon',
				'root > div[1] > div[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > div[2]: rcx-box rcx-box--animated rcx-box--full rcx-select rcx-select--invalid',
				'root > div[2] > div[0]: rcx-box rcx-box--full rcx-select__field',
				'root > div[2] > div[0] > div: rcx-box rcx-box--full rcx-select__values',
				'root > div[2] > div[0] > div > button: rcx-box rcx-box--full rcx-input-box--undecorated rcx-select__focus rcx-select__focus--button',
				'root > div[2] > div[1]: rcx-box rcx-box--full rcx-select__addon',
				'root > div[2] > div[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > div[3]: rcx-box rcx-box--animated rcx-box--full rcx-select rcx-select--disabled',
				'root > div[3] > div[0]: rcx-box rcx-box--full rcx-select__field',
				'root > div[3] > div[0] > div: rcx-box rcx-box--full rcx-select__values',
				'root > div[3] > div[0] > div > button: rcx-box rcx-box--full rcx-input-box--undecorated rcx-select__focus rcx-select__focus--button',
				'root > div[3] > div[1]: rcx-box rcx-box--full rcx-select__addon',
				'root > div[3] > div[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > div[4]: rcx-box rcx-box--animated rcx-box--full rcx-select',
				'root > div[4] > div[0]: rcx-box rcx-box--full rcx-select__field',
				'root > div[4] > div[0] > div: rcx-box rcx-box--full rcx-select__values',
				'root > div[4] > div[0] > div > input: rcx-box rcx-box--animated rcx-box--full rcx-input-box rcx-input-box--undecorated',
				'root > div[4] > div[0] > div > button: rcx-box rcx-chip',
				'root > div[4] > div[0] > div > button > span: rcx-box rcx-chip__text',
				'root > div[4] > div[0] > div > button > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-cross',
				'root > div[4] > div[1]: rcx-box rcx-box--full rcx-select__addon',
				'root > div[4] > div[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
			].join('\n'),
		);
	},
};
