import { useAbsoluteUrl, useEndpoint } from '@rocket.chat/ui-contexts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

export type BackgroundEffectAssets = {
	runtimeUrl: string;
	modelUrl: string;
	presets: { id: string; url: string }[];
};

const MANIFEST_TIMEOUT_MS = 10_000;

/** Where the workspace serves the effects' files: `assets` once known, and `load` for code that cannot wait on a render. */
export const useBackgroundEffectAssets = () => {
	const queryClient = useQueryClient();
	const getBackgroundEffects = useEndpoint('GET', '/v1/video-conference.backgroundEffects');
	const absoluteUrl = useAbsoluteUrl();

	// The file URLs carry their versions, so they are asked for once per page.
	const query = useMemo(
		() => ({
			queryKey: ['background-effect-assets'] as const,
			queryFn: async (): Promise<BackgroundEffectAssets> => {
				const { runtime, model, presets } = await getBackgroundEffects(undefined, { signal: AbortSignal.timeout(MANIFEST_TIMEOUT_MS) });
				return {
					runtimeUrl: absoluteUrl(runtime),
					modelUrl: absoluteUrl(model),
					presets: presets.map(({ id, path }) => ({ id, url: absoluteUrl(path) })),
				};
			},
			staleTime: Infinity,
			retry: false,
		}),
		[getBackgroundEffects, absoluteUrl],
	);

	const { data: assets } = useQuery(query);
	const load = useCallback(() => queryClient.fetchQuery(query), [queryClient, query]);

	return { assets, load };
};
