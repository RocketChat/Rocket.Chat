import type { Meta, StoryObj } from '@storybook/react';
import { createRef, useState } from 'react';
import { expect, fireEvent, fn, userEvent, waitFor, within } from 'storybook/test';

import { ariaSnapshot, classContract, expectForwards, skipA11yRules } from '../../testing/g0.js';
import PaginatedMultiSelect from './PaginatedMultiSelect.js';
import PaginatedMultiSelectFiltered from './PaginatedMultiSelectFiltered.js';
import { PaginatedSelect } from './PaginatedSelect.js';
import PaginatedSelectFiltered from './PaginatedSelectFiltered.js';

// G0 characterization of PaginatedSelect, PaginatedMultiSelect and their filtered versions on their develop
// implementation. The options are virtualized, so a jsdom run with no layout renders none: the specs assert the fields, not
// the rows. A rewrite passes these unedited, in jest and in the compiled zero-runtime Storybook; see src/testing/README.md.
export default {
	title: 'Characterization/PaginatedSelect',
	component: PaginatedSelect,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof PaginatedSelect>;

type Story = StoryObj<typeof PaginatedSelect>;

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

const onChange = fn();

// The first element the story renders: the browser build can put a style element before it
const storyRoot = (canvas: HTMLElement) =>
	[...canvas.children].find((child) => !['STYLE', 'SCRIPT', 'LINK'].includes(child.tagName)) as HTMLElement;

export const Forwarding: Story = {
	render: () => (
		<>
			<PaginatedSelect
				options={options}
				onChange={onChange}
				className='consumer-class'
				title='paginated title'
				data-qa='paginated-qa'
				data-anything='anything'
				id='paginated-id'
				aria-labelledby='labelled-by'
				aria-describedby='described-by'
				placeholder='Pick one'
			/>
			<span id='labelled-by'>Label</span>
			<span id='described-by'>Hint</span>
		</>
	),
	play: async ({ canvasElement }) => {
		const root = storyRoot(canvasElement);
		await expectForwards(canvasElement, root, {
			'className': 'consumer-class',
			'title': 'paginated title',
			'data-qa': 'paginated-qa',
			'data-anything': 'anything',
		});
		await expect(root).not.toHaveAttribute('id');

		const control = canvasElement.querySelector('button') as HTMLButtonElement;
		await expect(control).toHaveAttribute('id', 'paginated-id');
		await expect(control).toHaveAttribute('aria-labelledby', 'labelled-by');
		await expect(control).toHaveAttribute('aria-describedby', 'described-by');
		await expect(control).toHaveAttribute('aria-haspopup', 'listbox');
		await expect(root).toHaveTextContent('Pick one');
	},
};

export const ValueAndOpen: Story = {
	// The options are virtualized, so the open listbox renders none without a measured height
	parameters: skipA11yRules('aria-required-children'),
	render: () => <PaginatedSelect aria-label='Letters' options={options} onChange={onChange} value='b' />,
	play: async ({ canvasElement }) => {
		stubResizeObserver();
		const user = userEvent.setup();
		const root = storyRoot(canvasElement);
		const control = canvasElement.querySelector('button') as HTMLButtonElement;
		await expect(root).toHaveTextContent('Bravo');

		await user.click(root);
		await expect(control).toHaveFocus();
		await waitFor(() => expect(root.querySelector('.rcx-icon--name-chevron-up')).not.toBeNull());
	},
};

export const Disabled: Story = {
	// the listbox of the selected values holds the control as well as the chosen options
	parameters: skipA11yRules('aria-required-children'),
	render: () => (
		<>
			<PaginatedSelect aria-label='Off' options={options} onChange={onChange} disabled />
			<PaginatedMultiSelect aria-label='Multi off' options={options} onChange={onChange} disabled />
		</>
	),
	play: async ({ canvasElement }) => {
		for (const control of canvasElement.querySelectorAll('button')) {
			await expect(control).toBeDisabled();
		}
	},
};

const multiRef = createRef<HTMLDivElement>();

export const MultiForwarding: Story = {
	// the listbox of the selected values holds the control as well as the chosen options
	parameters: skipA11yRules('aria-required-children'),
	render: () => (
		<>
			<PaginatedMultiSelect
				{...{ ref: multiRef }}
				options={options}
				onChange={onChange}
				className='consumer-class'
				title='multi title'
				data-qa='multi-qa'
				id='multi-id'
				aria-labelledby='labelled-by'
				placeholder='Pick some'
			/>
			<span id='labelled-by'>Label</span>
		</>
	),
	play: async ({ canvasElement }) => {
		const root = storyRoot(canvasElement);
		await expectForwards(canvasElement, root, {
			'className': 'consumer-class',
			'title': 'multi title',
			'data-qa': 'multi-qa',
			'ref': multiRef,
		});
		const control = canvasElement.querySelector('button') as HTMLButtonElement;
		await expect(control).toHaveAttribute('id', 'multi-id');
		await expect(control).toHaveAttribute('aria-labelledby', 'labelled-by');
		await expect(control).toHaveTextContent('Pick some');
	},
};

export const MultiRemovesAChip: Story = {
	// the listbox of the selected values holds the control as well as the chosen options
	parameters: skipA11yRules('aria-required-children'),
	render: () => (
		<PaginatedMultiSelect aria-label='Chips' options={options} onChange={onChange} value={[options[0], options[2]]} withTitle />
	),
	play: async ({ canvasElement }) => {
		const user = userEvent.setup();
		const chips = within(canvasElement).getAllByRole('option');
		await expect(chips).toHaveLength(2);
		await expect(chips[0]).toHaveTextContent('Alpha');
		await expect(chips[1]).toHaveTextContent('Charlie');
		await expect(chips[0]).toHaveAttribute('title', 'Alpha');

		await user.click(chips[1]);
		await expect(onChange).toHaveBeenLastCalledWith([options[0]]);
		// the value is controlled, so the chips stay until the consumer changes it
		await expect(within(canvasElement).getAllByRole('option')).toHaveLength(2);
	},
};

export const FilteredInputs: Story = {
	// the listbox of the selected values holds the control as well as the chosen options
	parameters: skipA11yRules('aria-required-children'),
	render: () => <FilteredHarness />,
	play: async ({ canvasElement }) => {
		const [single, multi] = [...canvasElement.querySelectorAll('input')];
		await expect(single).toHaveAttribute('placeholder', 'Search one');
		await expect(multi).toHaveAttribute('placeholder', 'Search some');

		await fireEvent.change(single, { target: { value: 'al' } });
		await waitFor(() => expect(canvasElement.querySelector('[data-testid="single"]')).toHaveTextContent('al'));
		await fireEvent.input(multi, { target: { value: 'ch' } });
		await waitFor(() => expect(canvasElement.querySelector('[data-testid="multi"]')).toHaveTextContent('ch'));
	},
};

function FilteredHarness() {
	const [single, setSingle] = useState<string | number | undefined>('');
	const [multi, setMulti] = useState('');

	return (
		<>
			<PaginatedSelectFiltered
				aria-label='Single'
				options={options}
				onChange={onChange}
				placeholder='Search one'
				filter={String(single ?? '')}
				setFilter={setSingle}
			/>
			<PaginatedMultiSelectFiltered
				aria-label='Multi'
				options={options}
				onChange={onChange}
				placeholder='Search some'
				filter={multi}
				setFilter={setMulti}
			/>
			<output data-testid='single'>{single}</output>
			<output data-testid='multi'>{multi}</output>
		</>
	);
}

const everyVariation = (
	<>
		<PaginatedSelect aria-label='Empty' options={options} onChange={onChange} placeholder='Pick one' />
		<PaginatedSelect aria-label='Selected' options={options} onChange={onChange} value='a' />
		<PaginatedSelect aria-label='Error' options={options} onChange={onChange} error='Required' />
		<PaginatedMultiSelect aria-label='Multi' options={options} onChange={onChange} value={[options[1]]} placeholder='Pick some' />
		<PaginatedMultiSelect aria-label='Multi error' options={options} onChange={onChange} error />
		<PaginatedSelectFiltered
			aria-label='Filtered'
			options={options}
			onChange={onChange}
			placeholder='Search'
			filter=''
			setFilter={() => undefined}
		/>
		<PaginatedMultiSelectFiltered aria-label='Multi filtered' options={options} onChange={onChange} placeholder='Search' filter='' />
	</>
);

export const AriaTree: Story = {
	// the listbox of the selected values holds the control as well as the chosen options
	parameters: skipA11yRules('aria-required-children'),
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(ariaSnapshot(canvasElement)).toBe(
			[
				'- text: "Pick one"',
				'- button "Empty" [haspopup=listbox]',
				'- text: "Alpha"',
				'- button "Selected" [haspopup=listbox]',
				'- button "Error" [haspopup=listbox]',
				'- listbox "Multi":',
				'  - button "Multi" [haspopup=listbox]:',
				'    - text: "Pick some"',
				'  - option "Bravo"',
				'- listbox "Multi error":',
				'  - button "Multi error" [haspopup=listbox]',
				'- textbox "Filtered" [haspopup=listbox]',
				'- listbox "Multi filtered":',
				'  - textbox "Multi filtered" [haspopup=listbox]',
			].join('\n'),
		);
	},
};

export const ClassContract: Story = {
	// the listbox of the selected values holds the control as well as the chosen options
	parameters: skipA11yRules('aria-required-children'),
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		await expect(classContract(canvasElement)).toBe(
			[
				'root > div[0]: rcx-box rcx-box--animated rcx-box--full rcx-select',
				'root > div[0] > div: rcx-box rcx-box--full rcx-select__wrapper rcx-select__wrapper--hidden',
				'root > div[0] > div > span: rcx-box rcx-box--full rcx-select__item',
				'root > div[0] > div > button: rcx-box rcx-box--full rcx-input-box--undecorated rcx-select__focus rcx-select__focus--button',
				'root > div[0] > div > div: rcx-box rcx-box--full rcx-select__addon',
				'root > div[0] > div > div > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > div[1]: rcx-box rcx-box--animated rcx-box--full rcx-select',
				'root > div[1] > div: rcx-box rcx-box--full rcx-select__wrapper rcx-select__wrapper--hidden',
				'root > div[1] > div > span: rcx-box rcx-box--full rcx-select__item',
				'root > div[1] > div > button: rcx-box rcx-box--full rcx-input-box--undecorated rcx-select__focus rcx-select__focus--button',
				'root > div[1] > div > div: rcx-box rcx-box--full rcx-select__addon',
				'root > div[1] > div > div > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > div[2]: rcx-box rcx-box--animated rcx-box--full rcx-select rcx-select--invalid',
				'root > div[2] > div: rcx-box rcx-box--full rcx-select__wrapper',
				'root > div[2] > div > button: rcx-box rcx-box--full rcx-input-box--undecorated rcx-select__focus rcx-select__focus--button',
				'root > div[2] > div > div: rcx-box rcx-box--full rcx-select__addon',
				'root > div[2] > div > div > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > div[3]: rcx-box rcx-box--full rcx-select',
				'root > div[3] > div[0]: rcx-box rcx-box--full rcx-select__field',
				'root > div[3] > div[0] > div: rcx-box rcx-box--full rcx-select__values rcx-select__values--spacious',
				'root > div[3] > div[0] > div > button[0]: rcx-box rcx-box--full rcx-input-box--undecorated rcx-select__focus rcx-select__focus--button',
				'root > div[3] > div[0] > div > button[1]: rcx-box rcx-chip rcx-select__chip',
				'root > div[3] > div[0] > div > button[1] > span: rcx-box rcx-chip__text',
				'root > div[3] > div[0] > div > button[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-cross',
				'root > div[3] > div[1]: rcx-box rcx-box--full rcx-select__addon',
				'root > div[3] > div[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > div[4]: rcx-box rcx-box--full rcx-select rcx-select--invalid',
				'root > div[4] > div[0]: rcx-box rcx-box--full rcx-select__field',
				'root > div[4] > div[0] > div: rcx-box rcx-box--full rcx-select__values rcx-select__values--spacious',
				'root > div[4] > div[0] > div > button: rcx-box rcx-box--full rcx-input-box--undecorated rcx-select__focus rcx-select__focus--button',
				'root > div[4] > div[1]: rcx-box rcx-box--full rcx-select__addon',
				'root > div[4] > div[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > div[5]: rcx-box rcx-box--animated rcx-box--full rcx-select',
				'root > div[5] > div: rcx-box rcx-box--full rcx-select__wrapper',
				'root > div[5] > div > input: rcx-box rcx-box--animated rcx-box--full rcx-input-box rcx-input-box--undecorated rcx-select__filter rcx-select__focus',
				'root > div[5] > div > div: rcx-box rcx-box--full rcx-select__addon',
				'root > div[5] > div > div > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
				'root > div[6]: rcx-box rcx-box--full rcx-select',
				'root > div[6] > div[0]: rcx-box rcx-box--full rcx-select__field',
				'root > div[6] > div[0] > div: rcx-box rcx-box--full rcx-select__values rcx-select__values--spacious',
				'root > div[6] > div[0] > div > input: rcx-box rcx-box--animated rcx-box--full rcx-input-box rcx-input-box--undecorated',
				'root > div[6] > div[1]: rcx-box rcx-box--full rcx-select__addon',
				'root > div[6] > div[1] > i: rcx-box rcx-box--full rcx-icon rcx-icon--name-chevron-down',
			].join('\n'),
		);
	},
};
