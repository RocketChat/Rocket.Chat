import { settings } from '../settings';
import { clientDependencies } from './clientDependencies';

jest.mock('../settings', () => ({ settings: { peek: jest.fn() } }));

jest.mock('../getUserAvatarURL', () => ({}));

it.each([
	[true, true],
	[false, false],
	[undefined, false],
])('uses post-quantum keys only when the setting is on: %s', (value, expected) => {
	(settings.peek as jest.Mock).mockImplementation((id) => (id === 'E2E_Enable_Post_Quantum' ? value : undefined));

	expect(clientDependencies.isPostQuantumEnabled?.()).toBe(expected);
});
