import type { ILivechatCustomField, Serialized } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { OperationResult } from '@rocket.chat/rest-typings';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import CustomFieldsTable from './CustomFieldsTable';

const createCustomFields = (count: number): Serialized<ILivechatCustomField>[] =>
	Array.from({ length: count }, (_, i) => ({
		_id: `field-${String(i + 1).padStart(2, '0')}`,
		label: `Label ${String(count - i).padStart(2, '0')}`,
		scope: i % 2 === 0 ? 'visitor' : 'room',
		visibility: i % 2 === 0 ? 'visible' : 'hidden',
		type: 'input',
		_updatedAt: '2024-01-01T00:00:00.000Z',
	}));

const createPaginatedEndpointMock = (fields: Serialized<ILivechatCustomField>[], serverLimit = 100) =>
	jest.fn(({ text, sort, offset = 0, count = 25 }: { text?: string; sort?: string; offset?: number; count?: number }) => {
		const filtered = text
			? fields.filter(
					(field) => field._id.toLowerCase().includes(text.toLowerCase()) || field.label.toLowerCase().includes(text.toLowerCase()),
				)
			: [...fields];

		if (sort) {
			const parsedSort = JSON.parse(sort) as Record<string, 1 | -1>;
			const [sortKey, direction] = Object.entries(parsedSort)[0] as [keyof Serialized<ILivechatCustomField>, 1 | -1];
			filtered.sort((a, b) => String(a[sortKey]).localeCompare(String(b[sortKey])) * direction);
		}

		const items = filtered.slice(offset, offset + Math.min(count, serverLimit));

		return {
			customFields: items,
			count: items.length,
			offset,
			total: filtered.length,
		};
	});

afterEach(() => {
	jest.useRealTimers();
	jest.clearAllMocks();
});

it('should render empty state without search input when there are no custom fields', async () => {
	const getCustomFields = createPaginatedEndpointMock([]);
	render(<CustomFieldsTable />, {
		wrapper: mockAppRoot().withEndpoint('GET', '/v1/livechat/custom-fields', getCustomFields).build(),
	});

	expect(await screen.findByText('No_custom_fields_yet')).toBeInTheDocument();
	expect(screen.queryByRole('textbox', { name: 'Search' })).not.toBeInTheDocument();
});

it('should search, sort, paginate, and reset to first page when search or sort changes', async () => {
	jest.useFakeTimers();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
	const getCustomFields = createPaginatedEndpointMock(createCustomFields(30));

	render(<CustomFieldsTable />, {
		wrapper: mockAppRoot().withEndpoint('GET', '/v1/livechat/custom-fields', getCustomFields).build(),
	});

	expect(await screen.findByText('field-01')).toBeInTheDocument();
	expect(screen.queryByText('field-26')).not.toBeInTheDocument();
	expect(getCustomFields).toHaveBeenCalledWith({
		sort: '{"_id":1}',
		offset: 0,
		count: 25,
	});

	await user.click(screen.getByRole('button', { name: 'Page 2' }));

	expect(await screen.findByText('field-26')).toBeInTheDocument();
	expect(screen.queryByText('field-01')).not.toBeInTheDocument();

	getCustomFields.mockClear();
	await user.click(screen.getByRole('columnheader', { name: 'Label' }));

	await waitFor(() =>
		expect(getCustomFields).toHaveBeenCalledWith({
			sort: '{"label":1,"_id":1}',
			offset: 0,
			count: 25,
		}),
	);
	expect(getCustomFields).not.toHaveBeenCalledWith(expect.objectContaining({ offset: 25 }));
	expect(await screen.findByText('field-30')).toBeInTheDocument();

	getCustomFields.mockClear();
	await user.click(screen.getByRole('columnheader', { name: 'Label' }));

	await waitFor(() =>
		expect(getCustomFields).toHaveBeenCalledWith({
			sort: '{"label":-1,"_id":1}',
			offset: 0,
			count: 25,
		}),
	);
	expect(await screen.findByText('field-01')).toBeInTheDocument();

	await user.click(screen.getByRole('button', { name: 'Page 2' }));
	expect(await screen.findByText('field-26')).toBeInTheDocument();

	getCustomFields.mockClear();
	const searchInput = screen.getByRole('textbox', { name: 'Search' });
	await user.type(searchInput, 'field-01');
	act(() => {
		jest.advanceTimersByTime(500);
	});

	await waitFor(() =>
		expect(getCustomFields).toHaveBeenCalledWith({
			text: 'field-01',
			sort: '{"label":-1,"_id":1}',
			offset: 0,
			count: 25,
		}),
	);
	expect(getCustomFields).not.toHaveBeenCalledWith(expect.objectContaining({ text: 'field-01', offset: 25 }));
	expect(await screen.findByText('field-01')).toBeInTheDocument();

	await user.clear(searchInput);
	await user.type(searchInput, 'non-matching-field');
	act(() => {
		jest.advanceTimersByTime(500);
	});

	expect(await screen.findByText('No_results_found')).toBeInTheDocument();
	expect(screen.getByRole('textbox', { name: 'Search' })).toHaveFocus();

	await user.clear(searchInput);
	act(() => {
		jest.advanceTimersByTime(500);
	});

	expect(screen.getByRole('textbox', { name: 'Search' })).toHaveFocus();
	expect(await screen.findByText('field-01')).toBeInTheDocument();
});

it('should fill pages when server caps count below itemsPerPage', async () => {
	const user = userEvent.setup();
	const getCustomFields = createPaginatedEndpointMock(createCustomFields(60), 10);

	render(<CustomFieldsTable />, {
		wrapper: mockAppRoot().withEndpoint('GET', '/v1/livechat/custom-fields', getCustomFields).build(),
	});

	expect(await screen.findByText('field-25')).toBeInTheDocument();
	expect(screen.queryByText('field-26')).not.toBeInTheDocument();

	await user.click(screen.getByRole('button', { name: 'Page 2' }));

	expect(await screen.findByText('field-50')).toBeInTheDocument();
	expect(screen.queryByText('field-25')).not.toBeInTheDocument();
});

it('should move back to previous valid page when current page becomes empty after deletion', async () => {
	const user = userEvent.setup();
	let fields = createCustomFields(26);
	const getCustomFields = jest.fn((params: { text?: string; sort?: string; offset?: number; count?: number }) =>
		createPaginatedEndpointMock(fields)(params),
	);
	const deleteCustomField = jest.fn(({ customFieldId }: { customFieldId: string }) => {
		fields = fields.filter((field) => field._id !== customFieldId);
		return null;
	});

	render(<CustomFieldsTable />, {
		wrapper: mockAppRoot()
			.withEndpoint('GET', '/v1/livechat/custom-fields', getCustomFields)
			.withEndpoint('POST', '/v1/livechat/custom-fields.delete', deleteCustomField)
			.build(),
	});

	expect(await screen.findByText('field-01')).toBeInTheDocument();

	await user.click(screen.getByRole('button', { name: 'Page 2' }));
	expect(await screen.findByText('field-26')).toBeInTheDocument();

	await user.click(screen.getByRole('button', { name: 'Remove' }));
	await user.click(await screen.findByRole('button', { name: 'Delete' }));

	await waitFor(() => expect(deleteCustomField).toHaveBeenCalledWith({ customFieldId: 'field-26' }));
	expect(await screen.findByText('field-01')).toBeInTheDocument();
	expect(screen.queryByText('No_results_found')).not.toBeInTheDocument();
});

it('should render error state and retry when fetching fails', async () => {
	const user = userEvent.setup();
	const fields = createCustomFields(1);
	const getCustomFields = jest
		.fn()
		.mockRejectedValueOnce(new Error('Failed to fetch'))
		.mockImplementationOnce(createPaginatedEndpointMock(fields));

	render(<CustomFieldsTable />, {
		wrapper: mockAppRoot().withEndpoint('GET', '/v1/livechat/custom-fields', getCustomFields).build(),
	});

	expect(await screen.findByText('Something_went_wrong')).toBeInTheDocument();

	await user.click(screen.getByRole('button', { name: 'Reload_page' }));

	expect(await screen.findByText('field-01')).toBeInTheDocument();
});

it('should not render the loading table alongside the error state when a supplemental page fails', async () => {
	const fields = createCustomFields(30);
	type CustomFieldsResponse = Serialized<OperationResult<'GET', '/v1/livechat/custom-fields'>>;
	let resolvePendingSupplemental: ((value: CustomFieldsResponse) => void) | undefined;
	const getCustomFields = jest.fn(({ offset = 0 }: { offset?: number }): Promise<CustomFieldsResponse> => {
		if (offset === 0) {
			return Promise.resolve({
				customFields: fields.slice(0, 10),
				count: 10,
				offset: 0,
				total: fields.length,
			});
		}

		if (offset === 10) {
			return Promise.reject(new Error('Supplemental request failed'));
		}

		return new Promise<CustomFieldsResponse>((resolve) => {
			resolvePendingSupplemental = resolve;
		});
	});

	const { unmount } = render(<CustomFieldsTable />, {
		wrapper: mockAppRoot().withEndpoint('GET', '/v1/livechat/custom-fields', getCustomFields).build(),
	});

	expect(await screen.findByText('Something_went_wrong')).toBeInTheDocument();
	expect(screen.queryByRole('table')).not.toBeInTheDocument();

	unmount();
	resolvePendingSupplemental?.({ customFields: [], count: 0, offset: 20, total: fields.length });
});

it('should restore the initial empty state after deleting the last field when only sort changed', async () => {
	const user = userEvent.setup();
	let fields = createCustomFields(1);
	const getCustomFields = jest.fn((params: { text?: string; sort?: string; offset?: number; count?: number }) =>
		createPaginatedEndpointMock(fields)(params),
	);
	const deleteCustomField = jest.fn(({ customFieldId }: { customFieldId: string }) => {
		fields = fields.filter((field) => field._id !== customFieldId);
		return null;
	});

	render(<CustomFieldsTable />, {
		wrapper: mockAppRoot()
			.withEndpoint('GET', '/v1/livechat/custom-fields', getCustomFields)
			.withEndpoint('POST', '/v1/livechat/custom-fields.delete', deleteCustomField)
			.build(),
	});

	expect(await screen.findByText('field-01')).toBeInTheDocument();

	await user.click(screen.getByRole('columnheader', { name: 'Label' }));
	expect(await screen.findByText('field-01')).toBeInTheDocument();

	await user.click(screen.getByRole('button', { name: 'Remove' }));
	await user.click(await screen.findByRole('button', { name: 'Delete' }));

	await waitFor(() => expect(deleteCustomField).toHaveBeenCalledWith({ customFieldId: 'field-01' }));
	expect(await screen.findByText('No_custom_fields_yet')).toBeInTheDocument();
	expect(screen.queryByRole('textbox', { name: 'Search' })).not.toBeInTheDocument();
});
