import { BackgroundEffectProvider } from '@rocket.chat/ui-conference/window';
import type { ReactNode } from 'react';

import { useBackgroundEffect } from './useBackgroundEffect.js';
import type { PreviewVideo } from '../usePreviewVideoTrack.js';

export type PreviewBackgroundEffectProps = { preview: PreviewVideo; baseUrl: string; children: ReactNode };

const PreviewBackgroundEffect = ({ preview, baseUrl, children }: PreviewBackgroundEffectProps) => {
	const { selection } = useBackgroundEffect({ track: preview.track, baseUrl });

	return <BackgroundEffectProvider value={selection}>{children}</BackgroundEffectProvider>;
};

export default PreviewBackgroundEffect;
