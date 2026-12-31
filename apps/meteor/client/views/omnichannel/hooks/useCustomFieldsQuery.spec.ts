import type { ILivechatCustomField, Serialized } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook, waitFor } from '@testing-library/react';

import { useCustomFieldsQuery } from './useCustomFieldsQuery';

const createCustomField = (id: string): Serialized<ILivechatCustomField> => ({
	_id: id,
	label: `Label ${id}`,
	scope: 'visitor',
	visibility: 'visible',
	type: 'input',
	_updatedAt: '2024-01-01T00:00:00.000Z',
});

const mockGetCustomFields = jest.fn();

afterEach(() => {
	jest.clearAllMocks();
});

it('should fetch custom fields with empty params when no query is passed', async () => {
	const customFields = [createCustomField('address')];
	mockGetCustomFields.mockResolvedValue({
		customFields,
		count: 1,
		offset: 0,
		total: 1,
	});

	const { result } = renderHook(() => useCustomFieldsQuery(), {
		wrapper: mockAppRoot().withEndpoint('GET', '/v1/livechat/custom-fields', mockGetCustomFields).build(),
	});

	await waitFor(() => expect(result.current.isSuccess).toBe(true));

	expect(mockGetCustomFields).toHaveBeenCalledWith({});
	expect(result.current.data?.customFields).toEqual(customFields);
});

it('should forward query parameters and cache by query', async () => {
	const customFields = [createCustomField('phone')];
	mockGetCustomFields.mockResolvedValue({
		customFields,
		count: 1,
		offset: 25,
		total: 26,
	});

	const query = { text: 'phone', sort: '{"label":-1}', offset: 25, count: 25 };
	const { result } = renderHook(() => useCustomFieldsQuery(query), {
		wrapper: mockAppRoot().withEndpoint('GET', '/v1/livechat/custom-fields', mockGetCustomFields).build(),
	});

	await waitFor(() => expect(result.current.isSuccess).toBe(true));

	expect(mockGetCustomFields).toHaveBeenCalledWith(query);
	expect(result.current.data?.customFields).toEqual(customFields);
});
