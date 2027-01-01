import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { createFakeMessage, createFakeSubscription } from '../../../../tests/mocks/data';
import { useCopyAction } from './useCopyAction';

const copyText = async (writeText: () => Promise<void>) => {
	Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
	const dispatchToastMessage = jest.fn();

	const { result } = renderHook(
		() => useCopyAction(createFakeMessage({ msg: 'Message to copy' }), { subscription: createFakeSubscription() }),
		{
			wrapper: mockAppRoot().withTranslations('en', 'core', { Copied: 'Copied' }).withToastMessageDispatch(dispatchToastMessage).build(),
		},
	);
	await result.current?.action(undefined as never);

	return dispatchToastMessage;
};

describe('useCopyAction', () => {
	afterEach(() => {
		Reflect.deleteProperty(navigator, 'clipboard');
	});

	it('should confirm the copy once the text is in the clipboard', async () => {
		const writeText = jest.fn().mockResolvedValue(undefined);

		const dispatchToastMessage = await copyText(writeText);

		expect(writeText).toHaveBeenCalledWith('Message to copy');
		expect(dispatchToastMessage.mock.calls).toEqual([[{ type: 'success', message: 'Copied' }]]);
	});

	it('should report the error when the browser rejects the copy', async () => {
		const error = new DOMException('Write permission denied.', 'NotAllowedError');

		const dispatchToastMessage = await copyText(jest.fn().mockRejectedValue(error));

		expect(dispatchToastMessage.mock.calls).toEqual([[{ type: 'error', message: error }]]);
	});
});
