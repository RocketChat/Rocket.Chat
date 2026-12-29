import { mockAppRoot } from '@rocket.chat/mock-providers';
import { LayoutContext, useCurrentRoutePath, useLayout, useRouter } from '@rocket.chat/ui-contexts';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';

import LayoutWithSidebar from './LayoutWithSidebar';

jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useCurrentRoutePath: jest.fn(),
	useRouter: jest.fn(),
}));

jest.mock('../../../navbar', () => () => <div>NavBar</div>);
jest.mock('../../../sidebar/SidebarRail', () => () => <div>SidebarRail</div>);
jest.mock('../../../sidebar/SidebarRail/SidebarRailHeader', () => () => <div>SidebarRailHeader</div>);
jest.mock('./AccessibilityShortcut', () => () => <div>AccessibilityShortcut</div>);
jest.mock('../../navigation/providers/RoomsNavigationProvider', () => () => <div>Navigationprovider</div>);
jest.mock('../../navigation', () => () => <div>NavigationRegion</div>);
jest.mock('../../../sidebar', () => ({ collapsed }: { collapsed?: boolean }) => <div>{collapsed ? 'Sidebar collapsed' : 'Sidebar'}</div>);

const mockedUseCurrentRoutePath = useCurrentRoutePath as jest.MockedFunction<typeof useCurrentRoutePath>;
const mockedUseRouter = useRouter as jest.MockedFunction<typeof useRouter>;

const LayoutWithOverlayedSpy = ({ setOverlayed, children }: { setOverlayed: (value: boolean) => void; children: ReactNode }) => {
	const layout = useLayout();

	return <LayoutContext.Provider value={{ ...layout, sidebar: { ...layout.sidebar, setOverlayed } }}>{children}</LayoutContext.Provider>;
};

describe('LayoutWithSidebar - First_Channel_After_Login navigation', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	const setupRouterMock = () => {
		const navigate = jest.fn();
		mockedUseRouter.mockReturnValue({ navigate } as any);
		return navigate;
	};

	it('redirects to First_Channel_After_Login on "/"', () => {
		const navigate = setupRouterMock();
		mockedUseCurrentRoutePath.mockReturnValue('/');

		render(<LayoutWithSidebar>content</LayoutWithSidebar>, {
			wrapper: mockAppRoot().withSetting('First_Channel_After_Login', 'general').build(),
		});

		expect(navigate).toHaveBeenCalledWith({ name: '/channel/general' });
	});

	it('strips leading "#" from First_Channel_After_Login before redirecting', () => {
		const navigate = setupRouterMock();
		mockedUseCurrentRoutePath.mockReturnValue('/');

		render(<LayoutWithSidebar>content</LayoutWithSidebar>, {
			wrapper: mockAppRoot().withSetting('First_Channel_After_Login', '#general').build(),
		});

		expect(navigate).toHaveBeenCalledWith({ name: '/channel/general' });
	});

	it('does NOT redirect if First_Channel_After_Login starts with "?"', () => {
		const navigate = setupRouterMock();
		mockedUseCurrentRoutePath.mockReturnValue('/');

		render(<LayoutWithSidebar>content</LayoutWithSidebar>, {
			wrapper: mockAppRoot().withSetting('First_Channel_After_Login', '?general').build(),
		});

		expect(navigate).not.toHaveBeenCalled();
	});

	it('does NOT redirect if First_Channel_After_Login starts with "##"', () => {
		const navigate = setupRouterMock();
		mockedUseCurrentRoutePath.mockReturnValue('/');

		render(<LayoutWithSidebar>content</LayoutWithSidebar>, {
			wrapper: mockAppRoot().withSetting('First_Channel_After_Login', '##general').build(),
		});

		expect(navigate).not.toHaveBeenCalled();
	});

	it('redirects when route is "/home"', () => {
		const navigate = setupRouterMock();
		mockedUseCurrentRoutePath.mockReturnValue('/home');

		render(<LayoutWithSidebar>content</LayoutWithSidebar>, {
			wrapper: mockAppRoot().withSetting('First_Channel_After_Login', 'general').build(),
		});

		expect(navigate).toHaveBeenCalled();
	});

	it('does NOT redirect if First_Channel_After_Login is empty', () => {
		const navigate = setupRouterMock();
		mockedUseCurrentRoutePath.mockReturnValue('/');

		render(<LayoutWithSidebar>content</LayoutWithSidebar>, {
			wrapper: mockAppRoot().withSetting('First_Channel_After_Login', '').build(),
		});

		expect(navigate).not.toHaveBeenCalled();
	});

	it('does NOT redirect on non-home routes (e.g. /admin)', () => {
		const navigate = setupRouterMock();
		mockedUseCurrentRoutePath.mockReturnValue('/admin' as any);

		render(<LayoutWithSidebar>content</LayoutWithSidebar>, {
			wrapper: mockAppRoot().withSetting('First_Channel_After_Login', 'general').build(),
		});

		expect(navigate).not.toHaveBeenCalled();
	});

	it('redirects only once even if component re-renders', () => {
		const navigate = setupRouterMock();
		mockedUseCurrentRoutePath.mockReturnValue('/');

		const { rerender } = render(<LayoutWithSidebar>content</LayoutWithSidebar>, {
			wrapper: mockAppRoot().withSetting('First_Channel_After_Login', 'general').build(),
		});

		rerender(<LayoutWithSidebar>content again</LayoutWithSidebar>);

		expect(navigate).toHaveBeenCalledTimes(1);
		expect(navigate).toHaveBeenCalledWith({ name: '/channel/general' });
	});
});

describe('LayoutWithSidebar - sidebarRail feature preview', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		mockedUseCurrentRoutePath.mockReturnValue('/channel/general' as any);
		mockedUseRouter.mockReturnValue({ navigate: jest.fn() } as any);
	});

	it('renders the legacy NavBar and hides SidebarRail when the sidebarRail feature preview is off', () => {
		render(<LayoutWithSidebar>content</LayoutWithSidebar>, {
			wrapper: mockAppRoot().build(),
		});

		expect(screen.getByText('NavBar')).toBeInTheDocument();
		expect(screen.queryByText('SidebarRailHeader')).not.toBeInTheDocument();
		expect(screen.queryByText('SidebarRail')).not.toBeInTheDocument();
	});

	it('renders SidebarRailHeader and SidebarRail when the sidebarRail feature preview is on', () => {
		render(<LayoutWithSidebar>content</LayoutWithSidebar>, {
			wrapper: mockAppRoot()
				.withSetting('Accounts_AllowFeaturePreview', true)
				.withUserPreference('featuresPreview', [{ name: 'sidebarRail', value: true }])
				.build(),
		});

		expect(screen.getByText('SidebarRailHeader')).toBeInTheDocument();
		expect(screen.getByText('SidebarRail')).toBeInTheDocument();
		expect(screen.queryByText('NavBar')).not.toBeInTheDocument();
	});

	it('collapses the room list on the Directory and Contact Center pages when the sidebarRail feature preview is on', () => {
		mockedUseCurrentRoutePath.mockReturnValue('/directory/teams' as any);

		const { rerender } = render(<LayoutWithSidebar>content</LayoutWithSidebar>, {
			wrapper: mockAppRoot()
				.withSetting('Accounts_AllowFeaturePreview', true)
				.withUserPreference('featuresPreview', [{ name: 'sidebarRail', value: true }])
				.build(),
		});

		expect(screen.getByText('Sidebar collapsed')).toBeInTheDocument();

		mockedUseCurrentRoutePath.mockReturnValue('/omnichannel-directory/chats' as any);
		rerender(<LayoutWithSidebar>content</LayoutWithSidebar>);

		expect(screen.getByText('Sidebar collapsed')).toBeInTheDocument();

		mockedUseCurrentRoutePath.mockReturnValue('/home');
		rerender(<LayoutWithSidebar>content</LayoutWithSidebar>);

		expect(screen.getByText('Sidebar')).toBeInTheDocument();
	});

	it('collapses the room list instead of showing the secondary sidebar on the Directory page when both feature previews are on', () => {
		mockedUseCurrentRoutePath.mockReturnValue('/directory/teams' as any);
		const setOverlayed = jest.fn();

		render(<LayoutWithSidebar>content</LayoutWithSidebar>, {
			wrapper: mockAppRoot()
				.withSetting('Accounts_AllowFeaturePreview', true)
				.withUserPreference('featuresPreview', [
					{ name: 'sidebarRail', value: true },
					{ name: 'secondarySidebar', value: true },
				])
				.wrap((children) => <LayoutWithOverlayedSpy setOverlayed={setOverlayed}>{children}</LayoutWithOverlayedSpy>)
				.build(),
		});

		expect(screen.getByText('Sidebar collapsed')).toBeInTheDocument();
		expect(screen.queryByText('Navigationprovider')).not.toBeInTheDocument();
		expect(setOverlayed).toHaveBeenCalledWith(true);
	});
});
