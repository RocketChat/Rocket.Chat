import { act, renderHook } from '@testing-library/react';

import { useRedirectToSetupWizard } from './useRedirectToSetupWizard';

let mockRouteName: string | undefined;
const mockRouteChangeListeners = new Set<() => void>();
const mockNavigate = jest.fn();

jest.mock(
	'@rocket.chat/ui-contexts',
	() => ({
		useRole: () => false,
		useRouter: () => mockRouter,
		useSetting: () => 'pending',
		useUserId: () => undefined,
	}),
	{ virtual: true },
);

const mockRouter = {
	getRouteName: () => mockRouteName,
	navigate: mockNavigate,
	subscribeToRouteChange: (onRouteChange: () => void) => {
		mockRouteChangeListeners.add(onRouteChange);
		return () => {
			mockRouteChangeListeners.delete(onRouteChange);
		};
	},
};

const renderRedirectHook = (routeName: string | undefined) => {
	mockRouteName = routeName;
	renderHook(() => useRedirectToSetupWizard());
};

describe('useRedirectToSetupWizard', () => {
	beforeEach(() => {
		mockNavigate.mockClear();
		mockRouteChangeListeners.clear();
	});

	it('does not redirect from a not-found route, but reevaluates after route changes', () => {
		renderRedirectHook('not-found');

		expect(mockNavigate).not.toHaveBeenCalled();

		act(() => {
			mockRouteName = 'home';
			mockRouteChangeListeners.forEach((onRouteChange) => onRouteChange());
		});

		expect(mockNavigate).toHaveBeenCalledWith('/setup-wizard');
	});

	it('does not redirect when already on the setup wizard route', () => {
		renderRedirectHook('setup-wizard');

		expect(mockNavigate).not.toHaveBeenCalled();
	});
});
