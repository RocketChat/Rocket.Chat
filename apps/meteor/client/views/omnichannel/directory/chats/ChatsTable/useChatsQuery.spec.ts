import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { initialValues } from '../../contexts/ChatsContext';
import { useChatsQuery } from './useChatsQuery';

const renderQuery = () => renderHook(() => useChatsQuery(), { wrapper: mockAppRoot().withPermission('view-livechat-rooms').build() });

describe('useChatsQuery', () => {
	it.each([
		['opened', { open: true, onhold: false, queued: false }],
		['closed', { open: false, onhold: false, queued: false }],
		['onhold', { open: true, onhold: true, queued: false }],
		['queued', { open: true, onhold: false, queued: true }],
	] as const)('maps %s to the room status flags', (status, flags) => {
		const { result } = renderQuery();
		expect(result.current({ ...initialValues, status }, ['ts', 'desc'])).toMatchObject(flags);
	});

	it('sends the guest name and all selected values, using tag names and the IDs of agents, departments and units', () => {
		const { result } = renderQuery();
		const filters = {
			...initialValues,
			guest: 'Visitor',
			servedBy: [
				{ value: 'a1', label: 'Alice' },
				{ value: 'a2', label: 'Bob' },
			],
			department: [
				{ value: 'd1', label: 'Sales' },
				{ value: 'd2', label: 'Support' },
			],
			tags: [
				{ _id: 't1', value: 'urgent', label: 'Urgent' },
				{ _id: 't2', value: 'review', label: 'Review' },
			],
			units: [
				{ value: 'u1', label: 'North' },
				{ value: 'u2', label: 'South' },
			],
		};

		expect(result.current(filters, ['ts', 'desc'])).toMatchObject({
			roomName: 'Visitor',
			agents: ['a1', 'a2'],
			departmentId: ['d1', 'd2'],
			tags: ['urgent', 'review'],
			units: ['u1', 'u2'],
		});
	});

	it('omits all filter parameters when the filters are cleared', () => {
		const { result } = renderQuery();
		expect(result.current(initialValues, ['ts', 'desc'])).toStrictEqual({ sort: '{"ts":-1}' });
	});
});
