import { act, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';

import { withResizeObserverMock } from '../../../mocks/withResizeObserverMock';
import { MultiSelect } from '../MultiSelect';
import PaginatedMultiSelect from '../PaginatedSelect/PaginatedMultiSelect';
import { PaginatedSelect } from '../PaginatedSelect/PaginatedSelect';
import SelectLegacy from './SelectLegacy';

withResizeObserverMock();

const pairs = [['1', 'Apple']];
const items = [{ value: '1', label: 'Apple' }];

describe.each<[string, ComponentType<any>, unknown[]]>([
	['SelectLegacy', SelectLegacy, pairs],
	['MultiSelect', MultiSelect, pairs],
	['PaginatedSelect', PaginatedSelect, items],
	['PaginatedMultiSelect', PaginatedMultiSelect, items],
])('[SelectAddon in %s]', (_name, Component, options) => {
	it('should open and close the list when clicked', async () => {
		const user = userEvent.setup();
		const { container } = render(<Component aria-label='Fruit' placeholder='Pick' options={options} onChange={jest.fn()} />);

		const addon = container.querySelector('.rcx-select__addon') as HTMLElement;
		const isOpen = () => addon.querySelector('.rcx-icon--name-chevron-down') === null;
		const pause = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));

		// An instant click would land before the blur settles and hide the bug.
		const clickAddon = async () => {
			await user.pointer({ keys: '[MouseLeft>]', target: addon });
			await pause();
			await user.pointer({ keys: '[/MouseLeft]', target: addon });
			await pause();
		};

		await clickAddon();
		expect(isOpen()).toBe(true);

		await clickAddon();
		expect(isOpen()).toBe(false);
	});
});
