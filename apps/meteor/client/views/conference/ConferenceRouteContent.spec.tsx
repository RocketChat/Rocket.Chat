import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';

import ConferenceRouteContent from './ConferenceRouteContent';
import { closeRefusedStore } from './lib/closeRefusedStore';

jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useRouteParameter: () => 'call-id',
	useSearchParameter: () => undefined,
}));
jest.mock('../root/MainLayout/AuthenticationCheck', () => ({ children }: { children: ReactNode }) => <>{children}</>);
jest.mock('../root/hooks/useKeyboardShortcutsHotkey', () => ({ useKeyboardShortcutsHotkey: jest.fn() }));

const callUnmounted = jest.fn();

jest.mock('./providers/ConferenceProvider', () => {
	const { useEffect } = jest.requireActual<typeof import('react')>('react');

	return () => {
		useEffect(() => callUnmounted, []);

		return <output>the call</output>;
	};
});

// A window reached by its address is one the browser will not close. It used to go on to the workspace's home.
it('takes the call down and says the window can be closed once the browser refused to close it', () => {
	render(<ConferenceRouteContent />, { wrapper: mockAppRoot().withJohnDoe().build() });

	expect(screen.getByRole('status')).toHaveTextContent('the call');

	act(() => closeRefusedStore.refuse());

	expect(screen.getByRole('alert')).toHaveTextContent('You_can_close_this_window');
	expect(screen.queryByRole('status')).not.toBeInTheDocument();
	expect(callUnmounted).toHaveBeenCalledTimes(1);
	expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
