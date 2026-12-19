import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { useIframeCommands } from './useIframeCommands';
import { router } from '../../../providers/RouterProvider';

jest.mock('../../../providers/RouterProvider', () => ({
	router: {
		navigate: jest.fn(),
		getSearchParameters: jest.fn(),
	},
}));

jest.mock('../../../hooks/useLoginWithCustomOauth', () => ({ useLoginWithCustomOauth: () => jest.fn() }));
jest.mock('../../../lib/AccountBox', () => ({ AccountBox: {} }));
jest.mock('../../../lib/loginServices', () => ({ loginServices: {} }));
jest.mock('../../../lib/baseURI', () => ({ baseURI: 'http://localhost:3000/' }));
jest.mock('../../../lib/meteorRuntimeConfig', () => ({ getRootUrlPathPrefix: () => '' }));

describe('useIframeCommands', () => {
	describe('go', () => {
		const go = (path: string, currentParams: Record<string, string>) => {
			jest.mocked(router.getSearchParameters).mockReturnValue(currentParams);
			renderHook(() => useIframeCommands(), {
				wrapper: mockAppRoot()
					.withSetting('Iframe_Integration_receive_enable', true)
					.withSetting('Iframe_Integration_receive_origin', '*')
					.build(),
			});

			window.dispatchEvent(new MessageEvent('message', { data: { externalCommand: 'go', path } }));
		};

		beforeEach(() => {
			jest.mocked(router.navigate).mockClear();
		});

		it('should not carry the message of the current location over to the new one', () => {
			go('/channel/random', { layout: 'embedded', msg: 'old-message', jumpContext: 'jumpToUnread' });

			expect(router.navigate).toHaveBeenCalledTimes(1);
			expect(router.navigate).toHaveBeenCalledWith({ pathname: '/channel/random', search: { layout: 'embedded' } });
		});

		it('should go to the message in the path', () => {
			go('/channel/random?msg=new-message', { layout: 'embedded', msg: 'old-message' });

			expect(router.navigate).toHaveBeenCalledTimes(1);
			expect(router.navigate).toHaveBeenCalledWith({
				pathname: '/channel/random',
				search: { layout: 'embedded', msg: 'new-message' },
			});
		});
	});
});
