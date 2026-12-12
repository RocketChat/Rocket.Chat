import { MockedAppRootBuilder } from '@rocket.chat/mock-providers/dist/MockedAppRootBuilder';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VirtuosoMockContext } from 'react-virtuoso';

import AutoCompleteDepartmentMultiple from './AutoCompleteDepartmentMultiple';
import { createFakeDepartment } from '../../../../tests/mocks/data';

const mockGetDepartments = jest.fn();
const appRoot = new MockedAppRootBuilder()
	.withEndpoint('GET', '/v1/livechat/department', mockGetDepartments)
	.wrap((children) => (
		<VirtuosoMockContext.Provider value={{ viewportHeight: 300, itemHeight: 28 }}>{children}</VirtuosoMockContext.Provider>
	));

it('should render autocomplete with checkbox', async () => {
	mockGetDepartments.mockResolvedValueOnce({
		departments: [createFakeDepartment({ name: 'Test Department' })],
		count: 1,
		offset: 0,
		total: 1,
	});

	render(<AutoCompleteDepartmentMultiple withCheckbox value={undefined} onChange={jest.fn()} />, { wrapper: appRoot.build() });

	await userEvent.click(screen.getByRole('listbox'));

	await waitFor(() => {
		const option = screen.getByRole('option', { hidden: true });
		expect(option).toHaveTextContent('Test Department');
		expect(within(option).getByRole('checkbox', { hidden: true })).toBeInTheDocument();
	});
});

it('should render autocomplete without checkbox', async () => {
	mockGetDepartments.mockResolvedValueOnce({
		departments: [createFakeDepartment({ name: 'Test Department' })],
		count: 1,
		offset: 0,
		total: 1,
	});

	render(<AutoCompleteDepartmentMultiple value={undefined} onChange={jest.fn()} />, { wrapper: appRoot.build() });

	await userEvent.click(screen.getByRole('listbox'));

	await waitFor(() => {
		const option = screen.getByRole('option', { hidden: true });
		expect(option).toHaveTextContent('Test Department');
		expect(within(option).queryByRole('checkbox', { hidden: true })).not.toBeInTheDocument();
	});
});
