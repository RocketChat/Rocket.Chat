import type { StreamControllerRef } from '@rocket.chat/mock-providers';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, waitFor } from '@testing-library/react';

import CloudAnnouncementsRegion from './CloudAnnouncementsRegion';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const renderRegion = () => {
	const notifyUser: StreamControllerRef<'notify-user'> = {};
	const notifyLogged: StreamControllerRef<'notify-logged'> = {};
	const reads = { count: 0 };

	render(<CloudAnnouncementsRegion />, {
		wrapper: mockAppRoot()
			.withJohnDoe()
			.withStream('notify-user', notifyUser)
			.withStream('notify-logged', notifyLogged)
			.withEndpoint('GET', '/v1/banners', () => {
				reads.count += 1;
				return { banners: [] } as any;
			})
			.build(),
	});

	const emitBurst = (size: number) =>
		act(() => {
			for (let i = 0; i < size; i++) {
				// A workspace sync notifies admins one banner at a time, on both streams
				notifyUser.controller?.emit('john.doe/banners' as any, [{ _id: `banner-${i}` }] as any);
				notifyLogged.controller?.emit('banner-changed', [{ bannerId: `banner-${i}` }]);
			}
		});

	return { reads, emitBurst };
};

describe('CloudAnnouncementsRegion', () => {
	it('should read the banners once for a burst of banner notifications', async () => {
		const { reads, emitBurst } = renderRegion();
		await waitFor(() => expect(reads.count).toBe(1));

		await emitBurst(490);

		await waitFor(() => expect(reads.count).toBe(2), { timeout: 3000 });
		await act(() => sleep(1500));
		expect(reads.count).toBe(2);
	});

	it('should read the banners again for a notification that arrives after the burst was read', async () => {
		const { reads, emitBurst } = renderRegion();
		await waitFor(() => expect(reads.count).toBe(1));

		await emitBurst(10);
		await waitFor(() => expect(reads.count).toBe(2), { timeout: 3000 });

		await emitBurst(1);
		await waitFor(() => expect(reads.count).toBe(3), { timeout: 3000 });
	});
});
