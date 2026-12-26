import type { App } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook } from '@testing-library/react';
import type { ReactElement } from 'react';

import { useAppInstallationHandler } from './useAppInstallationHandler';

const setModal = jest.fn();
const dispatchToastMessage = jest.fn();

jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useSetModal: () => setModal,
	useToastMessageDispatch: () => dispatchToastMessage,
}));
jest.mock('../../admin/subscription/hooks/useCheckoutUrl', () => ({ useCheckoutUrl: () => () => '' }));
jest.mock('./useAppsOrchestration', () => ({
	useAppsOrchestration: () => ({ buildExternalAppRequest: async () => ({ url: 'https://example.com' }) }),
}));

it('tells the user in their language that the app was requested', async () => {
	const { result } = renderHook(
		() =>
			useAppInstallationHandler({
				app: { id: 'app-id', name: 'App', marketplaceVersion: '1.0.0' } as App,
				action: 'request',
				onDismiss: jest.fn(),
				onSuccess: jest.fn(),
				setIsPurchased: jest.fn(),
			}),
		{
			wrapper: mockAppRoot()
				.withEndpoint('POST', '/apps/notify-admins', () => undefined as any)
				.withTranslations('en', 'core', { App_request_submitted: 'Pedido enviado' })
				.build(),
		},
	);

	await act(() => result.current());

	const modal: ReactElement<{ confirm: (message: Record<string, unknown>) => void }> = setModal.mock.lastCall[0];
	act(() => modal.props.confirm({ message: 'please' }));

	expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'success', message: 'Pedido enviado' });
});
