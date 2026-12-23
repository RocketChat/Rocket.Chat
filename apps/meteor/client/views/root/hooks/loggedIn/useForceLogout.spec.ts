import { renderHook } from '@testing-library/react';

import AuthenticationProvider from '../../../../providers/AuthenticationProvider/AuthenticationProvider';
import { useForceLogout } from './useForceLogout';

const setForceLogout = jest.fn();
const mockWipeLocalAuth = jest.fn();

jest.mock('../../../../lib/loginServices', () => ({}));
jest.mock('../../../../meteor/login/saml', () => ({}));
jest.mock('../../../../meteor/accounts', () => ({
	clearLocalSession: () => mockWipeLocalAuth(),
	subscribeLoggingIn: () => () => undefined,
	isLoggingIn: () => false,
}));

jest.mock('../../../../lib/sdk/ddpSdk', () => ({
	getDdpSdk: () => ({ account: { user: { token: 'active' } } }),
}));
let forceLogoutListener: (sessionId?: string) => void = () => undefined;

jest.mock('@rocket.chat/ui-contexts', () => ({
	AuthenticationContext: jest.requireActual('@rocket.chat/ui-contexts').AuthenticationContext,
	useWipeLocalAuth: jest.requireActual('@rocket.chat/ui-contexts').useWipeLocalAuth,
	useSetting: () => false,
	useStream: () => (_key: string, callback: (sessionId?: string) => void) => {
		forceLogoutListener = callback;
		return () => undefined;
	},
	useSessionDispatch: () => setForceLogout,
	useConnectionSessionId: () => 'this-session',
}));

describe('useForceLogout', () => {
	beforeEach(() => {
		setForceLogout.mockClear();
		mockWipeLocalAuth.mockClear();
		localStorage.setItem('Meteor.loginToken', 'active');
	});

	afterEach(() => localStorage.clear());

	it('ignores a targeted logout for a socket whose login another tab replaced', () => {
		renderHook(() => useForceLogout('user-id'), { wrapper: AuthenticationProvider });
		setForceLogout.mockClear();
		localStorage.setItem('Meteor.loginToken', 'replacement');
		forceLogoutListener('this-session');
		expect(mockWipeLocalAuth).not.toHaveBeenCalled();
		expect(setForceLogout).not.toHaveBeenCalled();
	});

	it('ignores a logout aimed at another session of the user', () => {
		renderHook(() => useForceLogout('user-id'), { wrapper: AuthenticationProvider });
		setForceLogout.mockClear();
		forceLogoutListener('other-session');
		expect(setForceLogout).not.toHaveBeenCalled();
		expect(mockWipeLocalAuth).not.toHaveBeenCalled();
	});

	it('logs out when the logout names this session', () => {
		renderHook(() => useForceLogout('user-id'), { wrapper: AuthenticationProvider });
		setForceLogout.mockClear();
		forceLogoutListener('this-session');
		expect(setForceLogout).toHaveBeenCalledWith(true);
		expect(mockWipeLocalAuth).toHaveBeenCalledTimes(1);
	});

	it('logs out when the logout names no session, as for every session of the user', () => {
		renderHook(() => useForceLogout('user-id'), { wrapper: AuthenticationProvider });
		setForceLogout.mockClear();
		forceLogoutListener(undefined);
		expect(setForceLogout).toHaveBeenCalledWith(true);
		expect(mockWipeLocalAuth).toHaveBeenCalledTimes(1);
	});
});
