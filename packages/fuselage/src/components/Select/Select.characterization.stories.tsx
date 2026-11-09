import type { Meta, StoryObj } from '@storybook/react';
import { createRef, useState } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { ariaSnapshot, classContract, expectForwards } from '../../testing/g0.js';
import Select from './Select.js';
import SelectFiltered from './SelectFiltered.js';
import type { SelectOption } from './SelectLegacy.js';
import SelectLegacy from './SelectLegacy.js';

// G0 characterization of Select, SelectLegacy and SelectFiltered on their develop implementation. A rewrite passes these
// unedited, in jest and in the compiled zero-runtime Storybook; see src/testing/README.md. The lists render in a portal, so
// the specs that open one query `document.body`.
export default {
	title: 'Characterization/Select',
	component: Select,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof Select>;

type Story = StoryObj<typeof Select>;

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

const triggerRef = createRef<HTMLElement>();
const handlers = { onFocus: fn(), onBlur: fn(), onKeyDown: fn() };

export const Forwarding: Story = {
	render: () => (
		<Select
			{...{ ref: triggerRef }}
			options={options}
			className='consumer-class'
			id='select-id'
			title='select title'
			data-qa='select-qa'
			data-anything='anything'
			aria-label='select label'
			aria-describedby='described-by'
			{...handlers}
		/>
	),
	play: async ({ canvasElement }) => {
		const trigger = canvasElement.querySelector('button') as HTMLElement;
		await expectForwards(canvasElement, trigger, {
			'className': 'consumer-class',
			'id': 'select-id',
			'title': 'select title',
			'data-qa': 'select-qa',
			'data-anything': 'anything',
			'aria-label': 'select label',
			'ref': triggerRef,
			handlers,
		});
		await expect(trigger).toHaveAttribute('aria-describedby', 'described-by');
		await expect(trigger).toHaveAttribute('type', 'button');
		await expect(trigger).toHaveAttribute('role', 'combobox');
		await expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');
		await expect(trigger).toHaveAttribute('aria-expanded', 'false');
	},
};

export const NameAndValue: Story = {
	render: () => (
		<>
			<Select aria-label='named' name='field' options={options} defaultSelectedKey='b' />
			<Select aria-label='unnamed' options={options} placeholder='Pick one' />
		</>
	),
	play: async ({ canvasElement }) => {
		const hidden = canvasElement.querySelector('input[type="hidden"]') as HTMLInputElement;
		await expect(hidden).toHaveAttribute('name', 'field');
		await expect(hidden).toHaveValue('b');
		await expect(canvasElement.querySelectorAll('input[type="hidden"]')).toHaveLength(1);

		const [named, unnamed] = [...canvasElement.querySelectorAll('button')];
		await expect(named).toHaveTextContent('Bravo');
		await expect(unnamed).toHaveTextContent('Pick one');
	},
};

const onChange = fn();

export const OpenAndSelect: Story = {
	render: () => <Select aria-label='Letters' options={options} onChange={onChange} />,
	play: async ({ canvasElement }) => {
		stubResizeObserver();
		const user = userEvent.setup();
		const trigger = canvasElement.querySelector('button') as HTMLElement;

		await user.click(trigger);
		await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'true'));
		const listbox = await body().findByRole('listbox', { name: 'Letters' });
		await expect(trigger).toHaveAttribute('aria-controls', listbox.id);

		const bravo = within(listbox).getByRole('option', { name: 'Bravo' });
		await user.click(bravo);
		await expect(onChange).toHaveBeenLastCalledWith('b');
		await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'false'));
		await expect(trigger).toHaveTextContent('Bravo');
		await expect(trigger).toHaveFocus();
	},
};

export const Keyboard: Story = {
	render: () => <Select aria-label='Keys' options={options} onChange={onChange} />,
	play: async ({ canvasElement }) => {
		stubResizeObserver();
		const user = userEvent.setup();
		const trigger = canvasElement.querySelector('button') as HTMLElement;

		trigger.focus();
		await user.keyboard('{ArrowDown}');
		await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'true'));
		const listbox = await body().findByRole('listbox', { name: 'Keys' });
		const [alpha, bravo] = within(listbox).getAllByRole('option');
		await expect(trigger).toHaveAttribute('aria-activedescendant', alpha.id);

		await user.keyboard('{ArrowDown}');
		await expect(trigger).toHaveAttribute('aria-activedescendant', bravo.id);
		await user.keyboard('{Enter}');
		await expect(onChange).toHaveBeenLastCalledWith('b');
		await expect(trigger).toHaveFocus();
	},
};

export const Disabled: Story = {
	render: () => <Select aria-label='Off' options={options} disabled />,
	play: async ({ canvasElement }) => {
		// the browser refuses a pointer on a disabled button; the click is there to show nothing opens
		const user = userEvent.setup({ pointerEventsCheck: 0 });
		const trigger = canvasElement.querySelector('button') as HTMLElement;
		await expect(trigger).toBeDisabled();
		await user.click(trigger);
		await expect(trigger).toHaveAttribute('aria-expanded', 'false');
	},
};

export const ErrorMarksTheTriggerInvalid: Story = {
	render: () => (
		<>
			<Select aria-label='with error' options={options} error='Required' />
			<Select aria-label='consumer invalid' options={options} aria-invalid='false' error='Required' />
			<Select aria-label='without error' options={options} />
		</>
	),
	play: async ({ canvasElement }) => {
		const [withError, consumer, withoutError] = [...canvasElement.querySelectorAll('button')];
		await expect(withError).toHaveAttribute('aria-invalid', 'true');
		await expect(consumer).toHaveAttribute('aria-invalid', 'false');
		await expect(withoutError).not.toHaveAttribute('aria-invalid');
	},
};

const legacyRef = createRef<HTMLInputElement>();
const onLegacyChange = fn();

export const LegacyForwarding: Story = {
	render: () => (
		<SelectLegacy
			{...{ ref: legacyRef }}
			options={options}
			onChange={onLegacyChange}
			className='consumer-class'
			title='legacy title'
			data-qa='legacy-qa'
			id='legacy-id'
			aria-labelledby='labelled-by'
			aria-describedby='described-by'
			placeholder='Pick one'
		/>
	),
	play: async ({ canvasElement }) => {
		const root = storyRoot(canvasElement);
		await expectForwards(canvasElement, root, {
			'className': 'consumer-class',
			'title': 'legacy title',
			'data-qa': 'legacy-qa',
		});

		const control = canvasElement.querySelector('button') as HTMLButtonElement;
		await expect(legacyRef.current).toBe(control);
		await expect(control).toHaveAttribute('id', 'legacy-id');
		await expect(control).toHaveAttribute('aria-labelledby', 'labelled-by');
		await expect(control).toHaveAttribute('aria-describedby', 'described-by');
		await expect(root).toHaveTextContent('Pick one');
	},
};

export const LegacyOpenAndSelect: Story = {
	render: () => <SelectLegacy aria-label='Legacy' options={options} onChange={onLegacyChange} />,
	play: async ({ canvasElement }) => {
		stubResizeObserver();
		const user = userEvent.setup();
		const root = storyRoot(canvasElement);

		await user.click(root);
		const charlie = await body().findByRole('option', { name: 'Charlie' });
		await user.pointer({ keys: '[MouseLeft>]', target: charlie });
		await expect(onLegacyChange).toHaveBeenLastCalledWith('c');
		await waitFor(() => expect(root).toHaveTextContent('Charlie'));
	},
};

export const LegacyDisabled: Story = {
	render: () => <SelectLegacy aria-label='Legacy off' options={options} onChange={onLegacyChange} disabled />,
	play: async ({ canvasElement }) => {
		await expect(canvasElement.querySelector('button')).toBeDisabled();
	},
};

export const FilteredInput: Story = {
	render: () => <FilteredHarness />,
	play: async ({ canvasElement }) => {
		stubResizeObserver();
		const user = userEvent.setup();
		const input = canvasElement.querySelector('input') as HTMLInputElement;
		await expect(input).toHaveAttribute('placeholder', 'Search');

		await user.type(input, 'br');
		await waitFor(() => expect(canvasElement.querySelector('[data-testid="filter"]')).toHaveTextContent('br'));
		await waitFor(() =>
			expect(
				body()
					.getAllByRole('option')
					.map((option) => option.textContent),
			).toEqual(['Bravo']),
		);
	},
};

function FilteredHarness() {
	const [filter, setFilter] = useState('');

	return (
		<>
			<SelectFiltered
				aria-label='Filtered'
				options={options}
				onChange={onLegacyChange}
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
		<Select aria-label='Select' options={options} placeholder='Placeholder' />
		<Select aria-label='Selected' options={options} defaultSelectedKey='a' />
		<Select aria-label='Small' options={options} small />
		<Select aria-label='Error' options={options} error='Required' />
		<Select aria-label='Disabled' options={options} disabled />
		<SelectLegacy aria-label='Legacy' options={options} onChange={onLegacyChange} placeholder='Legacy' />
		<SelectLegacy aria-label='Legacy error' options={options} onChange={onLegacyChange} error='Required' value='a' />
		<SelectFiltered aria-label='Filtered' options={options} onChange={onLegacyChange} placeholder='Filter' />
	</>
);

export const AriaTree: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(ariaSnapshot(canvasElement)).toBe(
			[
				'- combobox "Select" [expanded=false] [haspopup=listbox]:',
				'  - text: "Placeholder"',
				'- combobox "Selected" [expanded=false] [haspopup=listbox]:',
				'  - text: "Alpha"',
				'- combobox "Small" [expanded=false] [haspopup=listbox]',
				'- combobox "Error" [expanded=false] [haspopup=listbox] [invalid]',
				'- combobox "Disabled" [disabled] [expanded=false] [haspopup=listbox]',
				'- text: "Legacy"',
				'- button "Legacy":',
				'  - text: "Legacy"',
				'- text: "Alpha"',
				'- button "Legacy error"',
				'- text: "Filter"',
				'- textbox "Filtered"',
			].join('\n'),
		);
	},
};

export const ClassContract: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(classContract(canvasElement)).toBe(
			[
				'root > button[0]: rcx-box rcx-box--animated rcx-box--full rcx-select rcx-select--trigger',
				'root > button[0] > span: rcx-box rcx-box--full rcx-select__value rcx-select__value--placeholder',
				'root > button[0] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > button[1]: rcx-box rcx-box--animated rcx-box--full rcx-select rcx-select--trigger',
				'root > button[1] > span: rcx-box rcx-box--full rcx-select__value',
				'root > button[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > button[2]: rcx-box rcx-box--animated rcx-box--full rcx-input-box--small rcx-select rcx-select--trigger',
				'root > button[2] > span: rcx-box rcx-box--full rcx-select__value rcx-select__value--placeholder rcx-select__value--small',
				'root > button[2] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > button[3]: rcx-box rcx-box--animated rcx-box--full rcx-select rcx-select--invalid rcx-select--trigger',
				'root > button[3] > span: rcx-box rcx-box--full rcx-select__value rcx-select__value--placeholder',
				'root > button[3] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > button[4]: rcx-box rcx-box--animated rcx-box--full rcx-select rcx-select--disabled rcx-select--trigger',
				'root > button[4] > span: rcx-box rcx-box--full rcx-select__value rcx-select__value--placeholder',
				'root > button[4] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > div[0]: rcx-box rcx-box--animated rcx-box--full rcx-select',
				'root > div[0] > div: rcx-box rcx-box--full rcx-select__wrapper rcx-select__wrapper--hidden',
				'root > div[0] > div > span: rcx-box rcx-box--full rcx-select__item rcx-select__item--placeholder',
				'root > div[0] > div > button: rcx-box rcx-box--full rcx-select__focus rcx-select__focus--button',
				'root > div[0] > div > div: rcx-box rcx-box--full rcx-select__addon',
				'root > div[0] > div > div > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > div[1]: rcx-box rcx-box--animated rcx-box--full rcx-select rcx-select--invalid',
				'root > div[1] > div: rcx-box rcx-box--full rcx-select__wrapper rcx-select__wrapper--hidden',
				'root > div[1] > div > span: rcx-box rcx-box--full rcx-select__item',
				'root > div[1] > div > button: rcx-box rcx-box--full rcx-select__focus rcx-select__focus--button',
				'root > div[1] > div > div: rcx-box rcx-box--full rcx-select__addon',
				'root > div[1] > div > div > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > div[2]: rcx-box rcx-box--animated rcx-box--full rcx-select',
				'root > div[2] > div: rcx-box rcx-box--full rcx-select__wrapper rcx-select__wrapper--hidden',
				'root > div[2] > div > span: rcx-box rcx-box--full rcx-select__item rcx-select__item--placeholder',
				'root > div[2] > div > input: rcx-box rcx-box--animated rcx-box--full rcx-input-box rcx-input-box--undecorated rcx-select__filter rcx-select__focus',
				'root > div[2] > div > div: rcx-box rcx-box--full rcx-select__addon',
				'root > div[2] > div > div > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
			].join('\n'),
		);
	},
};
