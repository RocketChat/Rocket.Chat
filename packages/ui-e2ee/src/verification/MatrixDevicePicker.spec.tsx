import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { mockMatrixClient } from '../testing/mockMatrixClient.js';
import MatrixDevicePicker, { type MatrixDevicePickerProps } from './MatrixDevicePicker.js';

const { withMatrixClient } = mockMatrixClient();

const first = { deviceId: 'RC-HOME-3bf4', displayName: 'Firefox', status: 'active', fingerprint: 'home' } as const;
const second = { ...first, deviceId: 'RC-WORK-91a2', fingerprint: 'work' };

const showPicker = (options: Partial<MatrixDevicePickerProps> = {}) => {
	const props = {
		devices: [first, second],
		busy: false,
		onRequest: jest.fn(),
		onRefresh: jest.fn(),
		onClose: jest.fn(),
		onHelp: jest.fn(),
		...options,
	};
	const user = userEvent.setup();
	const { rerender } = render(<MatrixDevicePicker {...props} />, { wrapper: mockAppRoot().wrap(withMatrixClient).build() });
	return { user, props, update: (changes: Partial<MatrixDevicePickerProps>) => rerender(<MatrixDevicePicker {...props} {...changes} />) };
};

it('distinguishes same-name devices and lets the keyboard inspect and request only the chosen one', async () => {
	const { user, props } = showPicker();
	expect(screen.getAllByText('Firefox')).toHaveLength(2);
	expect(screen.getByText(/…3bf4/)).toBeVisible();
	expect(screen.getByText(/…91a2/)).toBeVisible();
	expect(screen.queryByText(/RC-HOME|RC-WORK/)).not.toBeInTheDocument();

	const details = screen.getByRole('button', { name: /Details.*RC-WORK-91a2/ });
	act(() => details.focus());
	await user.keyboard('{Enter}');
	expect(details).toHaveAttribute('aria-expanded', 'true');
	expect(screen.getByText(/RC-WORK-91a2/)).toBeVisible();
	expect(screen.queryByText(/RC-HOME-3bf4/)).not.toBeInTheDocument();
	await user.keyboard(' ');
	expect(screen.queryByText(/RC-WORK-91a2/)).not.toBeInTheDocument();
	expect(props.onRequest).not.toHaveBeenCalled();

	await user.tab({ shift: true });
	const request = screen.getByRole('button', { name: /Federation_Matrix_Access_send_request.*RC-WORK-91a2/ });
	expect(request).toHaveFocus();
	expect(request).toHaveAttribute('data-peer-device', second.deviceId);
	await user.keyboard('{Enter}');
	expect(props.onRequest).toHaveBeenCalledTimes(1);
	expect(props.onRequest).toHaveBeenCalledWith(second.deviceId);
});

it('refreshes the inventory without offering stale requests or announcing an empty list during loading', async () => {
	const { user, props, update } = showPicker({ devices: [] });
	expect(screen.getByText('Federation_Matrix_Verify_no_devices')).toBeVisible();
	const refresh = screen.getByRole('button', { name: 'Federation_Matrix_Refresh_devices' });
	await user.click(refresh);
	expect(props.onRefresh).toHaveBeenCalledTimes(1);
	update({ busy: true, devices: [] });
	expect(screen.getByRole('status')).toHaveTextContent('Loading');
	expect(screen.queryByText('Federation_Matrix_Verify_no_devices')).not.toBeInTheDocument();
	expect(refresh).toBeDisabled();
	update({ busy: true, devices: [first] });
	const request = screen.getByTestId('matrix-verify-request');
	expect(request).toBeDisabled();
	await user.click(request);
	expect(props.onRequest).not.toHaveBeenCalled();
	update({ devices: [second] });
	expect(screen.getByTestId('matrix-verify-request')).toHaveAttribute('data-peer-device', second.deviceId);
	expect(screen.getByTestId('matrix-verify-request')).toBeEnabled();
});

it('offers help instead of recovery when there is no key and names an unlabeled device', async () => {
	const { user, props } = showPicker({ devices: [{ ...first, displayName: '   ' }] });
	expect(screen.getByText('Federation_Matrix_Other_browser')).toBeVisible();
	expect(screen.queryByText('Federation_Matrix_Access_key_instead')).not.toBeInTheDocument();
	await user.click(screen.getByText('Federation_Matrix_Access_cannot_access_device'));
	expect(props.onHelp).toHaveBeenCalledTimes(1);
	expect(props.onRequest).not.toHaveBeenCalled();
});

it('offers recovery even if the last device disappeared, and permits going back without a request', async () => {
	const onRecover = jest.fn();
	const { user, props } = showPicker({ devices: [], onRecover });
	expect(screen.queryByTestId('matrix-verify-request')).not.toBeInTheDocument();
	expect(screen.queryByText('Federation_Matrix_Access_help')).not.toBeInTheDocument();
	await user.click(screen.getByText('Federation_Matrix_Access_key_instead'));
	expect(onRecover).toHaveBeenCalledTimes(1);
	await user.click(screen.getByRole('button', { name: 'Back' }));
	expect(props.onClose).toHaveBeenCalledTimes(1);
	expect(props.onRequest).not.toHaveBeenCalled();
});
