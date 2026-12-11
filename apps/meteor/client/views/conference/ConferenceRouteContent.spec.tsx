import { render } from '@testing-library/react';
import type { ReactNode } from 'react';

import ConferenceRouteContent from './ConferenceRouteContent';

let mockCallId = 'call-a';
const mockMounted = jest.fn();

jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useRouteParameter: () => mockCallId,
	useSearchParameter: () => undefined,
}));

jest.mock('./providers/ConferenceProvider', () => {
	const { useState } = jest.requireActual('react');

	const MockConferenceProvider = ({ callId }: { callId: string }) => {
		useState(() => mockMounted(callId));

		return null;
	};

	return { __esModule: true, default: MockConferenceProvider };
});

jest.mock('./ConferencePage', () => ({ __esModule: true, default: () => null }));
jest.mock('./ConferenceStartPage', () => ({ __esModule: true, default: () => null }));
jest.mock('./ConferencePageError', () => ({ __esModule: true, default: () => null }));
jest.mock('../root/MainLayout/AuthenticationCheck', () => ({
	__esModule: true,
	default: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('../root/hooks/useKeyboardShortcutsHotkey', () => ({ useKeyboardShortcutsHotkey: jest.fn() }));

// A link to another conference moves the window in place, and what it held of the first call, such as having
// joined it here, says nothing about the second.
it('starts over when the window is sent to another conference', () => {
	const { rerender } = render(<ConferenceRouteContent />);

	mockCallId = 'call-b';
	rerender(<ConferenceRouteContent />);

	expect(mockMounted.mock.calls).toEqual([['call-a'], ['call-b']]);
});
