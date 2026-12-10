import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import { useBackgroundEffectAssets } from './useBackgroundEffectAssets.js';

const getBackgroundEffects = jest.fn();

jest.mock('@rocket.chat/ui-contexts', () => ({
	useEndpoint: () => getBackgroundEffects,
	useAbsoluteUrl: () => (path: string) => `https://workspace/chat/${path}`,
}));

const renderAssets = () => {
	const queryClient = new QueryClient();
	const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
	return renderHook(() => useBackgroundEffectAssets(), { wrapper });
};

beforeEach(() => {
	getBackgroundEffects.mockReset();
	getBackgroundEffects.mockResolvedValue({
		runtime: 'video-conference/background-effects/runtime/1.0.0',
		model: 'video-conference/background-effects/model/abc/segmenter.tflite',
		presets: [{ id: 'dusk-light', path: 'video-conference/background-effects/presets/def/dusk-light.jpg' }],
	});
});

it('names each file by its URL in the workspace', async () => {
	const { result } = renderAssets();

	await waitFor(() =>
		expect(result.current.assets).toEqual({
			runtimeUrl: 'https://workspace/chat/video-conference/background-effects/runtime/1.0.0',
			modelUrl: 'https://workspace/chat/video-conference/background-effects/model/abc/segmenter.tflite',
			presets: [{ id: 'dusk-light', url: 'https://workspace/chat/video-conference/background-effects/presets/def/dusk-light.jpg' }],
		}),
	);
});

it('asks the workspace once, and again after a failure', async () => {
	getBackgroundEffects.mockRejectedValueOnce(new Error('unreachable'));
	const { result } = renderAssets();

	await expect(result.current.load()).rejects.toThrow('unreachable');
	const assets = await result.current.load();
	await result.current.load();

	expect(assets.presets).toHaveLength(1);
	expect(getBackgroundEffects).toHaveBeenCalledTimes(2);
});
