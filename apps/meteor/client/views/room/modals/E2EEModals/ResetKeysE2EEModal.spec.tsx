import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { fakeE2EERoom, withE2EE } from '../../../../../tests/mocks/client/fakeE2EE';
import ResetKeysE2EEModal from './ResetKeysE2EEModal';

const confirmReset = async (resetKey: () => Promise<void>) => {
	const dispatchToast = jest.fn();
	const onCancel = jest.fn();
	const getRoom = async () => ({ ...fakeE2EERoom('WAITING_KEYS'), resetKey });

	render(<ResetKeysE2EEModal roomType='channel' roomId='room-id' onCancel={onCancel} />, {
		wrapper: mockAppRoot().wrap(withE2EE({ getRoom })).withToastMessageDispatch(dispatchToast).build(),
	});
	await userEvent.click(screen.getByRole('button', { name: 'E2E_reset_encryption_keys' }));
	await waitFor(() => expect(onCancel).toHaveBeenCalled());

	return dispatchToast;
};

describe('ResetKeysE2EEModal', () => {
	it('should reset the key of the room and close', async () => {
		const resetKey = jest.fn(async () => undefined);

		expect(await confirmReset(resetKey)).toHaveBeenCalledWith({ type: 'success', message: 'E2E_reset_encryption_keys_success' });
		expect(resetKey).toHaveBeenCalledTimes(1);
	});

	it('should show an error and close when the reset fails', async () => {
		const dispatchToast = await confirmReset(() => Promise.reject(new Error()));

		expect(dispatchToast).toHaveBeenCalledWith({ type: 'error', message: 'E2E_reset_encryption_keys_error' });
	});
});
