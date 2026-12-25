import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render } from '@testing-library/react';
import '@testing-library/jest-dom';

import EditCustomEmoji from './EditCustomEmoji';

let capturedOnUpload: ((file: Blob) => void) | undefined;

jest.mock('@rocket.chat/ui-client', () => ({
	...jest.requireActual('@rocket.chat/ui-client'),
	useSingleFileInput: (onUpload: (file: Blob) => void) => {
		capturedOnUpload = onUpload;
		return [() => undefined];
	},
}));

const emojiData = {
	_id: 'emoji-1',
	name: 'smile',
	aliases: ['happy'],
	extension: 'png',
	etag: '123',
};

describe('EditCustomEmoji', () => {
	const originalCreateObjectURL = URL.createObjectURL;
	const originalRevokeObjectURL = URL.revokeObjectURL;

	beforeEach(() => {
		capturedOnUpload = undefined;
		let count = 0;
		URL.createObjectURL = jest.fn(() => `blob:edit-emoji-${++count}`);
		URL.revokeObjectURL = jest.fn();
	});

	afterEach(() => {
		URL.createObjectURL = originalCreateObjectURL;
		URL.revokeObjectURL = originalRevokeObjectURL;
	});

	it('does not create or revoke object URLs for existing server emoji previews', () => {
		const { unmount } = render(<EditCustomEmoji data={emojiData} close={jest.fn()} onChange={jest.fn()} />, {
			wrapper: mockAppRoot().build(),
		});

		expect(URL.createObjectURL).not.toHaveBeenCalled();
		unmount();
		expect(URL.revokeObjectURL).not.toHaveBeenCalled();
	});

	it('revokes blob URLs when replacing the emoji file and on unmount', () => {
		const { unmount } = render(<EditCustomEmoji data={emojiData} close={jest.fn()} onChange={jest.fn()} />, {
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
		expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:edit-emoji-1');

		unmount();
		expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:edit-emoji-2');
		expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
	});
});
