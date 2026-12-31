import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import AddCustomEmoji from './AddCustomEmoji';

let capturedOnUpload: ((file: Blob) => void) | undefined;

jest.mock('@rocket.chat/ui-client', () => ({
	...jest.requireActual('@rocket.chat/ui-client'),
	useSingleFileInput: (onUpload: (file: Blob) => void) => {
		capturedOnUpload = onUpload;
		return [() => undefined];
	},
}));

describe('AddCustomEmoji', () => {
	const originalCreateObjectURL = URL.createObjectURL;
	const originalRevokeObjectURL = URL.revokeObjectURL;

	beforeEach(() => {
		capturedOnUpload = undefined;
		let count = 0;
		URL.createObjectURL = jest.fn(() => `blob:add-emoji-${++count}`);
		URL.revokeObjectURL = jest.fn();
	});

	afterEach(() => {
		URL.createObjectURL = originalCreateObjectURL;
		URL.revokeObjectURL = originalRevokeObjectURL;
	});

	it('revokes previous blob URL when replacing emoji preview and on unmount', () => {
		const { unmount } = render(<AddCustomEmoji close={jest.fn()} onChange={jest.fn()} />, {
			wrapper: mockAppRoot().build(),
		});

		act(() => {
			capturedOnUpload?.(new Blob(['first'], { type: 'image/png' }));
		});
		expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
		expect(URL.revokeObjectURL).not.toHaveBeenCalled();

		act(() => {
			capturedOnUpload?.(new Blob(['second'], { type: 'image/png' }));
		});
		expect(URL.createObjectURL).toHaveBeenCalledTimes(2);
		expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:add-emoji-1');

		unmount();
		expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:add-emoji-2');
		expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
	});

	it('does not create or revoke object URLs when unmounted without selecting a file', async () => {
		const { unmount } = render(<AddCustomEmoji close={jest.fn()} onChange={jest.fn()} />, {
			wrapper: mockAppRoot().build(),
		});

		await userEvent.click(screen.getByText('Cancel'));
		unmount();

		expect(URL.createObjectURL).not.toHaveBeenCalled();
		expect(URL.revokeObjectURL).not.toHaveBeenCalled();
	});
});
