import { mockAppRoot } from '@rocket.chat/mock-providers';
import { useSetting } from '@rocket.chat/ui-contexts';
import { renderHook } from '@testing-library/react';

import { e2ePasswordPrompts } from '../../../../lib/e2ee';
import { useE2EEState } from '../../../room/hooks/useE2EEState';
import { useE2EEncryption } from './useE2EEncryption';

jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useSetting: jest.fn(),
}));

jest.mock('../../../../lib/e2ee', () => ({
	e2e: { setState: jest.fn() },
	e2eeEngines: {},
	e2ePasswordPrompts: { askPasswordForNewKey: jest.fn() },
	startE2EE: jest.fn(async () => undefined),
}));

jest.mock('../../../room/hooks/useE2EEState', () => ({ useE2EEState: jest.fn() }));

const setPostQuantumEnabled = (enabled: boolean) =>
	jest.mocked(useSetting).mockImplementation((id: string, fallback?: unknown) => (id === 'E2E_Enable_Post_Quantum' ? enabled : fallback));

const render = () => renderHook(() => useE2EEncryption(), { wrapper: mockAppRoot().withJohnDoe().build() });

beforeEach(() => jest.clearAllMocks());

it('asks for the password when the setting arrives after the session is ready', () => {
	jest.mocked(useE2EEState).mockReturnValue('READY');
	setPostQuantumEnabled(false);
	const { rerender } = render();
	expect(e2ePasswordPrompts.askPasswordForNewKey).not.toHaveBeenCalled();

	setPostQuantumEnabled(true);
	rerender();

	expect(e2ePasswordPrompts.askPasswordForNewKey).toHaveBeenCalledTimes(1);
});

it('does not ask for the password while the user still has to save a new one', () => {
	jest.mocked(useE2EEState).mockReturnValue('SAVE_PASSWORD');
	setPostQuantumEnabled(true);

	render();

	expect(e2ePasswordPrompts.askPasswordForNewKey).not.toHaveBeenCalled();
});
