import type { ICustomUserStatus } from '@rocket.chat/core-typings';
import { UserStatus } from '@rocket.chat/core-typings';

import { UserStatuses } from './userStatuses';
import type { UserStatusStreamCallback, UserStatusStreamer } from './userStatuses';

const createCustomStatus = (overrides: Partial<ICustomUserStatus> = {}): ICustomUserStatus => ({
	_id: 'custom-1',
	name: 'In a meeting',
	statusType: UserStatus.BUSY,
	_updatedAt: new Date('2026-01-01T00:00:00.000Z'),
	...overrides,
});

describe('UserStatuses', () => {
	let statuses: UserStatuses;

	beforeEach(() => {
		statuses = new UserStatuses();
	});

	describe('sync', () => {
		it('should skip custom statuses with invalid or empty statusType without throwing', async () => {
			const invalidEmpty = createCustomStatus({ _id: 'empty-1', name: 'Empty', statusType: '' });
			const invalidUnknown = createCustomStatus({ _id: 'unknown-1', name: 'Unknown', statusType: 'invalid' });
			const valid = createCustomStatus({ _id: 'valid-1', name: 'Lunch', statusType: UserStatus.AWAY });

			await expect(statuses.sync(async () => [invalidEmpty, invalidUnknown, valid])).resolves.toBeUndefined();

			const ids = Array.from(statuses).map((status) => status.id);
			expect(ids).toContain('valid-1');
			expect(ids).not.toContain('empty-1');
			expect(ids).not.toContain('unknown-1');
		});
	});

	describe('watch', () => {
		it('should skip updateCustomUserStatus events with invalid statusType and still handle valid events', () => {
			const handlers = new Map<string, UserStatusStreamCallback>();
			const unsubscribe = jest.fn();
			const stream: UserStatusStreamer = (event, cb) => {
				handlers.set(event, cb);
				return unsubscribe;
			};
			const onChange = jest.fn();

			const stop = statuses.watch(stream, onChange);

			const updateHandler = handlers.get('updateCustomUserStatus');
			const deleteHandler = handlers.get('deleteCustomUserStatus');
			expect(updateHandler).toBeDefined();
			expect(deleteHandler).toBeDefined();

			expect(() =>
				updateHandler?.({
					userStatusData: createCustomStatus({ _id: 'empty-1', name: 'Empty', statusType: '' }),
				}),
			).not.toThrow();
			expect(onChange).not.toHaveBeenCalled();

			updateHandler?.({
				userStatusData: createCustomStatus({ _id: 'valid-1', name: 'Lunch', statusType: UserStatus.AWAY }),
			});
			expect(onChange).toHaveBeenCalledTimes(1);
			expect(Array.from(statuses).find((status) => status.id === 'valid-1')).toEqual({
				id: 'valid-1',
				name: 'Lunch',
				statusType: UserStatus.AWAY,
				localizeName: false,
			});

			deleteHandler?.({
				userStatusData: createCustomStatus({ _id: 'valid-1' }),
			});
			expect(onChange).toHaveBeenCalledTimes(2);
			expect(Array.from(statuses).find((status) => status.id === 'valid-1')).toBeUndefined();

			stop();
			expect(unsubscribe).toHaveBeenCalledTimes(2);
		});
	});
});
