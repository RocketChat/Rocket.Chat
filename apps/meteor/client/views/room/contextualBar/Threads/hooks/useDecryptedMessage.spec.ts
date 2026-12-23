import { isE2EEMessage, type IMessage } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook, waitFor } from '@testing-library/react';

import { withE2EE } from '../../../../../../tests/mocks/client/fakeE2EE';
import { onClientMessageReceived } from '../../../../../lib/onClientMessageReceived';
import { useDecryptedMessage } from './useDecryptedMessage';

jest.mock('../../../../../lib/onClientMessageReceived', () => ({ onClientMessageReceived: jest.fn() }));

// Mock the dependencies
jest.mock('@rocket.chat/core-typings', () => ({
	...jest.requireActual('@rocket.chat/core-typings'),
	isE2EEMessage: jest.fn(),
}));

describe('useDecryptedMessage', () => {
	const decryptMessage = jest.fn();
	const wrapper = mockAppRoot().wrap(withE2EE({ decryptMessage })).build();

	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('should return the original message for non-E2EE messages', () => {
		(isE2EEMessage as jest.MockedFunction<typeof isE2EEMessage>).mockReturnValue(false);
		const message: any = { msg: 'Hello, world!' };

		const { result } = renderHook(() => useDecryptedMessage(message), { wrapper });

		expect(result.current).toBe('Hello, world!');
		expect(decryptMessage).not.toHaveBeenCalled();
	});

	it('shows decrypted Matrix thread titles and never treats pending server text as the title', async () => {
		jest.mocked(isE2EEMessage).mockReturnValue(true);
		const message = { t: 'e2e', e2e: 'pending', msg: 'server text', content: { algorithm: 'm.megolm.v1.aes-sha2' } } as IMessage;
		jest.mocked(onClientMessageReceived).mockResolvedValue({ ...message, msg: 'private title', e2e: 'done' });
		const { result } = renderHook(() => useDecryptedMessage(message), { wrapper });
		expect(result.current).not.toBe('server text');
		await waitFor(() => expect(result.current).toBe('private title'));
		expect(decryptMessage).not.toHaveBeenCalled();
	});

	it('should return decrypted message for E2EE messages', async () => {
		(isE2EEMessage as jest.MockedFunction<typeof isE2EEMessage>).mockReturnValue(true);
		decryptMessage.mockResolvedValue({ msg: 'Decrypted message' });
		const message: any = { msg: 'Encrypted message' };
		const { result } = renderHook(() => useDecryptedMessage(message), { wrapper });

		await waitFor(() => {
			expect(result.current).not.toBe('E2E_message_encrypted_placeholder');
		});

		expect(result.current).toBe('Decrypted message');
		expect(decryptMessage).toHaveBeenCalledWith(message);
	});

	it('should handle E2EE messages with attachments', async () => {
		(isE2EEMessage as jest.MockedFunction<typeof isE2EEMessage>).mockReturnValue(true);
		decryptMessage.mockResolvedValue({
			attachments: [{ description: 'Attachment description' }],
		});
		const message: any = { msg: 'Encrypted message with attachment' };

		const { result } = renderHook(() => useDecryptedMessage(message), { wrapper });

		await waitFor(() => {
			expect(result.current).toBe('Attachment description');
		});

		expect(result.current).toBe('Attachment description');
		expect(decryptMessage).toHaveBeenCalledWith(message);
	});

	it('should handle E2EE messages with attachments but no description', async () => {
		(isE2EEMessage as jest.MockedFunction<typeof isE2EEMessage>).mockReturnValue(true);
		decryptMessage.mockResolvedValue({
			attachments: [{}],
		});
		const message: any = { msg: 'Encrypted message with attachment' };

		const { result } = renderHook(() => useDecryptedMessage(message), { wrapper });

		await waitFor(() => {
			expect(result.current).toBe('E2E_message_encrypted_placeholder');
		});

		await waitFor(() => {
			expect(result.current).toBe('Message_with_attachment');
		});

		expect(decryptMessage).toHaveBeenCalledWith(message);
	});
});
